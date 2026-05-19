"use client";

import { useEffect, useState } from "react";
import { useFirebaseAuth } from "@/context/FirebaseAuthContext";
import { doc, getDoc, setDoc, collection, getDocs, query, where, deleteDoc, updateDoc, arrayRemove } from "firebase/firestore";
import { db, auth } from "@/lib/firebase";
import { Trash2, Shield, Landmark, User, AlertTriangle } from "lucide-react";

interface Member {
  id: string;
  name: string;
  email: string;
  role: string;
  phone?: string;
  joinDate?: string;
  groupId?: string;
  groupName?: string;
}

export default function MembersPage() {
  const { user: currentUser, loading: authLoading } = useFirebaseAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const isAdmin = currentUser?.role === "Admin";

  useEffect(() => {
    if (isAdmin && !authLoading && currentUser) {
      fetchGroups();
    }
  }, [isAdmin, authLoading, currentUser]);

  const fetchGroups = async () => {
    try {
      const groupsSnapshot = await getDocs(collection(db, "groups"));
      const userGroups: { id: string; name: string }[] = [];
      groupsSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.members && data.members.includes(currentUser?.uid)) {
          userGroups.push({
            id: doc.id,
            name: data.group_name || data.name || "Unnamed Group",
          });
        }
      });
      setGroups(userGroups);
      if (userGroups.length > 0) {
        setSelectedGroupId(userGroups[0].id);
      }
    } catch (error) {
      console.error("Error fetching groups:", error);
    }
  };

  useEffect(() => {
    if (selectedGroupId && isAdmin) {
      fetchMembers();
    }
  }, [selectedGroupId, isAdmin]);

  const fetchMembers = async () => {
    try {
      setLoading(true);
      
      const groupRef = doc(db, "groups", selectedGroupId);
      const groupSnap = await getDoc(groupRef);
      const groupData = groupSnap.data();
      const memberIds = groupData?.members || [];
      
      const membersList: Member[] = [];
      for (const memberId of memberIds) {
        const userDoc = await getDoc(doc(db, "users", memberId));
        if (userDoc.exists()) {
          const userData = userDoc.data();
          const memberRoleDoc = await getDoc(doc(db, "groups", selectedGroupId, "group_members", memberId));
          const role = memberRoleDoc.exists() ? memberRoleDoc.data()?.role : userData.role || "Member";
          
          membersList.push({
            id: memberId,
            name: userData.name || "Unknown",
            email: userData.email,
            role: role,
            phone: userData.phone,
            joinDate: memberRoleDoc.exists() ? memberRoleDoc.data()?.joinedAt?.toDate?.()?.toISOString() : userData.createdAt,
            groupId: selectedGroupId,
            groupName: groupData?.group_name,
          });
        }
      }
      setMembers(membersList);
    } catch (error) {
      console.error("Failed to fetch members:", error);
    } finally {
      setLoading(false);
    }
  };

  const getToken = async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return null;
    return await firebaseUser.getIdToken();
  };

  const updateRole = async (userId: string, newRole: string) => {
    try {
      const token = await getToken();
      if (!token) {
        setMessage({ type: "error", text: "Not authenticated" });
        return;
      }
      const response = await fetch("/api/members/update-role", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ user_id: userId, role_name: newRole }),
      });

      const data = await response.json();

      if (response.ok) {
        setMessage({ type: "success", text: `Member role updated to ${newRole} successfully!` });
        fetchMembers();
        setTimeout(() => setMessage(null), 3000);
      } else {
        setMessage({ type: "error", text: data.error || "Failed to update role" });
        setTimeout(() => setMessage(null), 3000);
      }
    } catch (error) {
      console.error("Error updating role:", error);
      setMessage({ type: "error", text: "Failed to update role" });
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const removeMember = async (userId: string, memberName: string) => {
    const confirmed = window.confirm(`Are you sure you want to remove ${memberName} from this group?`);
    if (!confirmed) return;

    setRemovingId(userId);
    try {
      const token = await getToken();
      if (!token) {
        setMessage({ type: "error", text: "Not authenticated" });
        return;
      }
      const response = await fetch("/api/members/remove-member", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ user_id: userId, group_id: selectedGroupId }),
      });

      const data = await response.json();

      if (response.ok) {
        setMessage({ type: "success", text: `${memberName} removed from group successfully!` });
        fetchMembers();
        setTimeout(() => setMessage(null), 3000);
      } else {
        setMessage({ type: "error", text: data.error || "Failed to remove member" });
        setTimeout(() => setMessage(null), 3000);
      }
    } catch (error) {
      console.error("Error removing member:", error);
      setMessage({ type: "error", text: "Failed to remove member" });
      setTimeout(() => setMessage(null), 3000);
    } finally {
      setRemovingId(null);
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "Admin":
        return <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200"><Shield className="w-3 h-3" /> Admin</span>;
      case "Treasurer":
        return <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 border border-blue-200"><Landmark className="w-3 h-3" /> Treasurer</span>;
      default:
        return <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 border border-gray-200"><User className="w-3 h-3" /> Member</span>;
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-ZA", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  if (authLoading) {
    return <div className="p-8 text-gray-500">Loading...</div>;
  }

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-center">
          <div className="text-red-600 text-lg font-bold mb-2">Access Denied</div>
          <p className="text-gray-600">Only administrators can view members.</p>
        </div>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="p-8 text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">No Groups</h1>
        <p className="text-gray-600">You are not a member of any groups yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Manage Group Members</h1>
        <p className="text-gray-500 mt-1">View, manage roles, and remove members from your stokvel group</p>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">Select Group</label>
        <select
          value={selectedGroupId}
          onChange={(e) => setSelectedGroupId(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
        >
          {groups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
      </div>

      {message && (
        <div className={`p-4 rounded-lg ${
          message.type === "success" ? "bg-green-50 text-green-800 border border-green-200" : "bg-red-50 text-red-800 border border-red-200"
        }`}>
          {message.text}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-gray-500">Loading members...</div>
      ) : (
        <div className="bg-white shadow-sm rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Member</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Joined</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {members.map((member) => (
                  <tr key={member.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm text-gray-900">{member.name}</td>
                    <td className="px-6 py-4 text-sm text-gray-500">{member.email}</td>
                    <td className="px-6 py-4">{getRoleBadge(member.role)}</td>
                    <td className="px-6 py-4 text-sm text-gray-500">{formatDate(member.joinDate)}</td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2 flex-wrap">
                        {member.role !== "Admin" && member.id !== currentUser?.uid && (
                          <button
                            onClick={() => updateRole(member.id, "Admin")}
                            className="text-xs bg-emerald-500 hover:bg-emerald-600 text-white px-2 py-1 rounded"
                          >
                            Make Admin
                          </button>
                        )}
                        {member.role !== "Treasurer" && member.role !== "Admin" && (
                          <button
                            onClick={() => updateRole(member.id, "Treasurer")}
                            className="text-xs bg-blue-500 hover:bg-blue-600 text-white px-2 py-1 rounded"
                          >
                            Make Treasurer
                          </button>
                        )}
                        {member.role !== "Member" && member.role !== "Admin" && (
                          <button
                            onClick={() => updateRole(member.id, "Member")}
                            className="text-xs bg-gray-500 hover:bg-gray-600 text-white px-2 py-1 rounded"
                          >
                            Make Member
                          </button>
                        )}
                        {member.id !== currentUser?.uid && (
                          <button
                            onClick={() => removeMember(member.id, member.name)}
                            disabled={removingId === member.id}
                            className="text-xs bg-red-500 hover:bg-red-600 text-white px-2 py-1 rounded flex items-center gap-1 disabled:opacity-50"
                          >
                            <Trash2 size={12} />
                            {removingId === member.id ? "Removing..." : "Remove"}
                          </button>
                        )}
                      </div>
                      {member.id === currentUser?.uid && (
                        <p className="text-xs text-amber-600 flex items-center gap-1 mt-1">
                          <AlertTriangle size={12} />
                          You cannot remove yourself
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
