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
    const userId = decodedToken.uid;

    const { groupId, payoutId, memberName, amount } = await req.json();

    if (!groupId || !payoutId || !memberName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const adminDb = getAdminDb();

    // Check if user is Treasurer or Admin (using users collection for role)
    const userDoc = await adminDb.collection('users').doc(userId).get();
    const userData = userDoc.data();
    const userRole = userData?.role;

    if (userRole !== 'Admin' && userRole !== 'Treasurer') {
      return NextResponse.json({ error: "Only Treasurers or Admins can initiate payouts" }, { status: 403 });
    }

    // Get the payout schedule item
    const payoutRef = adminDb.collection('payout_schedules').doc(payoutId);
    const payoutDoc = await payoutRef.get();

    if (!payoutDoc.exists) {
      return NextResponse.json({ error: "Payout not found" }, { status: 404 });
    }

    const payoutData = payoutDoc.data();

    // UAT 3: Check if this is the next payout (position 1)
    if (payoutData?.position !== 1) {
      return NextResponse.json({ 
        error: "Payouts must follow the schedule order. Only the next member in line can be paid." 
      }, { status: 400 });
    }

    // Check if already paid
    if (payoutData?.status === 'completed') {
      return NextResponse.json({ error: "This payout has already been completed" }, { status: 400 });
    }

    // Simulate payout processing (manual recording since Stripe outbound payouts require Connect)
    const now = new Date().toISOString();
    
    // Update the payout schedule item to completed
    await payoutRef.update({
      status: 'completed',
      paidAt: now,
      paidBy: userId,
      paidByName: userData?.name || decodedToken.email || 'Treasurer',
    });

    // Create a record in the payouts collection for history
    const payoutsCollection = adminDb.collection('payouts');
    await payoutsCollection.add({
      groupId,
      memberId: payoutData?.userId,
      memberName: payoutData?.memberName || memberName,
      amount: payoutData?.amount || amount,
      payoutDate: now,
      status: 'completed',
      paymentMethod: 'manual',
      initiatedBy: userId,
      initiatedByName: userData?.name || decodedToken.email || 'Treasurer',
      createdAt: now,
    });

    // Rotate the schedule: remove first item, decrement positions of remaining
    const allSchedules = await adminDb.collection('payout_schedules')
      .where('groupId', '==', groupId)
      .orderBy('position', 'asc')
      .get();

    const batch = adminDb.batch();
    
    // Delete the completed payout
    batch.delete(payoutRef);
    
    // Decrement positions of remaining payouts
    let position = 1;
    for (const doc of allSchedules.docs) {
      if (doc.id !== payoutId) {
        batch.update(doc.ref, { position: position });
        position++;
      }
    }
    
    await batch.commit();

    return NextResponse.json({ 
      success: true, 
      message: `Payout of R${amount} to ${memberName} completed successfully`,
      nextPayout: position > 1 ? true : false
    });
  } catch (error) {
    console.error("Error processing payout:", error);
    return NextResponse.json({ error: "Failed to process payout" }, { status: 500 });
  }
}
