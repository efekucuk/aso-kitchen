import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "@/lib/db";
import { users, accounts, sessions, verificationTokens, creditBalances } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/auth/signin",
    error: "/auth/error",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        token.id = user.id;

        // Fetch plan from DB
        const dbUser = await db.query.users.findFirst({
          where: eq(users.id, user.id),
        });
        token.plan = dbUser?.plan ?? "free";
      }

      // Check admin status on every JWT refresh
      const adminEmails = (process.env.ADMIN_EMAILS || "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      token.isAdmin = !!token.email && adminEmails.includes(token.email.toLowerCase());

      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id as string;
        (session.user as unknown as Record<string, unknown>).plan = token.plan as string;
        session.user.isAdmin = !!token.isAdmin;
      }
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      // Initialize credit balance for new users
      if (user.id) {
        const now = new Date();
        const resetAt = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        await db.insert(creditBalances).values({
          userId: user.id,
          monthlyCredits: 10,
          monthlyUsed: 0,
          bonusCredits: 0,
          cycleResetAt: resetAt,
        });
      }
    },
  },
});
