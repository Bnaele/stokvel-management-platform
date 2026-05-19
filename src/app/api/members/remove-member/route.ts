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

    const adminDb = getAdminDb();
    
    // Check if requester is Admin
    const adminDoc = await adminDb.collection('users').doc(adminUserId).get();
    const adminData = adminDoc.data();

    if (!adminData || adminData.role !== 'Admin') {
      return NextResponse.json({ error: "Only Admins can remove members" }, { status: 403 });
    }

    const { user_id, group_id } = await req.json();

    if (!user_id || !group_id) {
      return NextResponse.json({ error: "Missing user_id or group_id" }, { status: 400 });
    }

    // Check if this is the last Admin in the group (UAT 4)
    const groupMembersRef = adminDb.collection('groups').doc(group_id).collection('group_members');
    const adminSnapshot = await groupMembersRef.where('role', '==', 'Admin').get();
    const adminCount = adminSnapshot.size;
    const isRemovingSelf = user_id === adminUserId;
    const isRemovingAdmin = adminSnapshot.docs.some(doc => doc.id === user_id);

    if (isRemovingAdmin && adminCount === 1) {
      return NextResponse.json({ 
        error: "Cannot remove the only Admin in the group. Please assign another Admin first." 
      }, { status: 400 });
    }

    if (isRemovingSelf && adminCount === 1) {
      return NextResponse.json({ 
        error: "You cannot remove yourself as the only Admin. Please assign another Admin first." 
      }, { status: 400 });
    }

    // Remove user from group_members subcollection
    await groupMembersRef.doc(user_id).delete();

    // Remove user from group's members array
    const groupRef = adminDb.collection('groups').doc(group_id);
    const groupDoc = await groupRef.get();
    const groupData = groupDoc.data();
    const currentMembers = groupData?.members || [];
    const updatedMembers = currentMembers.filter((id: string) => id !== user_id);
    await groupRef.update({ members: updatedMembers });

    return NextResponse.json({ success: true, message: "Member removed successfully" });
  } catch (error) {
    console.error("Error removing member:", error);
    return NextResponse.json({ error: "Failed to remove member" }, { status: 500 });
  }
}
