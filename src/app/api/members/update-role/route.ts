import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const token = authHeader.split('Bearer ')[1];
    const adminAuth = getAdminAuth();
    const decodedToken = await adminAuth.verifyIdToken(token);
    const adminUserId = decodedToken.uid;

    // Check if requester is Admin using Admin SDK
    const adminDb = getAdminDb();
    const adminDoc = await adminDb.collection('users').doc(adminUserId).get();
    const adminData = adminDoc.data();

    if (!adminData || adminData.role !== 'Admin') {
      return NextResponse.json({ error: "Only Admins can update roles" }, { status: 403 });
    }

    const { user_id, role_name } = await req.json();

    if (!user_id || !role_name) {
      return NextResponse.json({ error: "Missing user_id or role_name" }, { status: 400 });
    }

    // Update user role in Firestore using Admin SDK
    const userRef = adminDb.collection('users').doc(user_id);
    await userRef.update({
      role: role_name,
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json({ success: true, message: `Role updated to ${role_name}` });
  } catch (error) {
    console.error("Error updating role:", error);
    return NextResponse.json({ error: "Failed to update role" }, { status: 500 });
  }
}
