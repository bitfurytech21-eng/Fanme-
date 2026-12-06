import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { Resend } from "resend";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const fromEmail = process.env.RESEND_FROM_EMAIL;

async function sendAppEmail(to: string, subject: string, html: string) {
  if (!resend || !fromEmail) {
    console.error("Email delivery is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL.");
    throw new Error("Email delivery is not configured. Contact the site administrator.");
  }
  const result = await resend.emails.send({ from: fromEmail, to, subject, html });
  if (result.error) throw new Error(result.error.message);
}

export const auth = betterAuth({
  appName: "Fanme",
  baseURL: process.env.BETTER_AUTH_URL || process.env.APP_URL || "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET || 'local-development-only-change-this-secret-before-deploying',
  trustedOrigins: [process.env.APP_URL, process.env.BETTER_AUTH_URL].filter(Boolean) as string[],
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      await sendAppEmail(user.email, "Reset your Fanme password", `<p>Use this secure link to reset your password:</p><p><a href="${url}">Reset password</a></p>`);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendAppEmail(user.email, "Verify your Fanme email", `<p>Welcome to Fanme. Verify your email address:</p><p><a href="${url}">Verify email</a></p>`);
    },
  },
  socialProviders: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {},
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "user", input: false },
      status: { type: "string", required: false, defaultValue: "active", input: false },
      planId: { type: "string", required: false, defaultValue: "free", input: false },
      creditsRemaining: { type: "number", required: false, defaultValue: 50, input: false },
      creditsTotal: { type: "number", required: false, defaultValue: 50, input: false },
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (newUser) => {
          await db.insert(schema.subscription).values({
            id: newUser.id,
            ownerId: newUser.id,
            planId: "free",
            billingCycle: "monthly",
            status: "active",
          }).onConflictDoNothing();
        },
        before: async (newUser) => {
          const bootstrapEmail = (process.env.ADMIN_BOOTSTRAP_EMAIL || 'bitfurytech21@gmail.com').trim().toLowerCase();
          if (bootstrapEmail && newUser.email.toLowerCase() === bootstrapEmail) {
            return { data: { ...newUser, role: "admin" } };
          }
          return { data: newUser };
        },
      },
    },
  },
});
