"use server";

import { getAdminDb } from "@/lib/firebase-admin";

// Pass the UID from the client side call
export async function getActiveMembership(uid: string) {
  if (!uid) return null;

  try {
    const db = getAdminDb();
    const userDoc = await db.collection("users").doc(uid).get();
    const userData = userDoc.data();

    if (!userData) return null;

    return {
      first_name: userData.name?.split(" ")[0] || "",
      surname: userData.name?.split(" ")[1] || "",
      email: userData.email,
      group_name: "Default Group",
      group_id: 1,
      role_name: userData.role || "Member",
    };
  } catch (error) {
    console.error("Action Error:", error);
    return null;
  }
}