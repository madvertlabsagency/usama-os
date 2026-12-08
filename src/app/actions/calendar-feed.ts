"use server";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { runAction } from "@/lib/action";
import { generateToken } from "@/lib/auth/password";

/** Creates (or replaces) the private calendar link. Replacing it stops the old link working. */
export async function enableCalendarFeedAction() {
  return runAction(
    async ({ tx, user }) => {
      const token = generateToken(32);
      const [row] = await tx.update(users).set({ calendarFeedToken: token }).where(eq(users.id, user.id)).returning({ token: users.calendarFeedToken });
      return { token: row.token! };
    },
    { message: "Calendar link ready" },
  );
}

export async function disableCalendarFeedAction() {
  return runAction(
    async ({ tx, user }) => {
      await tx.update(users).set({ calendarFeedToken: null }).where(eq(users.id, user.id));
      return null;
    },
    { message: "Calendar link turned off — calendars using it will stop updating" },
  );
}

export async function setCalendarConfidentialAction(include: boolean) {
  return runAction(
    async ({ tx, user }) => {
      await tx.update(users).set({ calendarIncludeConfidential: include === true }).where(eq(users.id, user.id));
      return null;
    },
    { message: include ? "Client business details will appear in your calendar" : "Client business items will show as “Confidential client work”" },
  );
}
