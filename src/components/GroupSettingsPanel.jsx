import React, { useState, useEffect } from 'react';
import { X, Edit2, UserPlus, UserMinus, ShieldPlus, ShieldMinus, Crown, Save, ChevronDown, ChevronUp } from 'lucide-react';
import {
    updateGroupMeta,
    addGroupMembers,
    removeGroupMembers,
    addGroupAdmins,
    removeGroupAdmins,
    transferGroupOwnership,
    fetchUsersByIds,
    deleteDialog
} from '../services/connecty.service';

const Section = ({ title, icon, children }) => {
    const [open, setOpen] = useState(true);
    return (
        <div className="gs-section">
            <div className="gs-section-header" onClick={() => setOpen(o => !o)}>
                <span className="gs-section-title">{icon} {title}</span>
                {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </div>
            {open && <div className="gs-section-body">{children}</div>}
        </div>
    );
};

const GroupSettingsPanel = ({ dialog, currentUserId, onClose, onUpdated, onDeleted }) => {
    const dialogId = dialog._id;
    const ownerId = dialog.user_id;
    const isOwner = parseInt(currentUserId) === ownerId;
    const admins = dialog.admins_ids || [];

    // Meta
    const [name, setName] = useState(dialog.name || '');
    const [description, setDescription] = useState(dialog.description || '');
    const [metaSaving, setMetaSaving] = useState(false);

    // Members
    const [addMemberId, setAddMemberId] = useState('');
    const [removeMemberId, setRemoveMemberId] = useState('');

    // Admins
    const [addAdminId, setAddAdminId] = useState('');
    const [removeAdminId, setRemoveAdminId] = useState('');

    // Owner
    const [newOwnerId, setNewOwnerId] = useState('');

    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [users, setUsers] = useState({});

    useEffect(() => {
        if (dialog.occupants_ids?.length) {
            fetchUsersByIds(dialog.occupants_ids)
                .then(res => {
                    const userMap = {};
                    res.items.forEach(u => {
                        userMap[u.user.id] = u.user;
                    });
                    setUsers(userMap);
                })
                .catch(err => console.error('Failed to fetch users:', err));
        }
    }, [dialog.occupants_ids]);

    const notify = (msg, isErr = false) => {
        if (isErr) setError(msg); else setStatus(msg);
        setTimeout(() => { setStatus(''); setError(''); }, 3000);
    };

    const handleMetaSave = async () => {
        if (!name.trim()) return notify('Group name cannot be empty', true);
        setMetaSaving(true);
        try {
            const updated = await updateGroupMeta(dialogId, { name, description });
            onUpdated(updated);
            notify('Group info updated ✅');
        } catch (e) { notify('Failed: ' + e.message, true); }
        setMetaSaving(false);
    };

    const handleAddMember = async () => {
        const id = parseInt(addMemberId);
        if (!id) return notify('Enter valid ID', true);
        try {
            const updated = await addGroupMembers(dialogId, [id]);
            onUpdated(updated); setAddMemberId('');
            notify(`User ${id} added ✅`);
        } catch (e) { notify('Failed: ' + e.message, true); }
    };

    const handleRemoveMember = async () => {
        const id = parseInt(removeMemberId);
        if (!id) return notify('Enter valid ID', true);
        try {
            const updated = await removeGroupMembers(dialogId, [id]);
            onUpdated(updated); setRemoveMemberId('');
            notify(`User ${id} removed ✅`);
        } catch (e) { notify('Failed: ' + e.message, true); }
    };

    const handleAddAdmin = async () => {
        const id = parseInt(addAdminId);
        if (!id) return notify('Enter valid ID', true);
        try {
            const updated = await addGroupAdmins(dialogId, [id]);
            onUpdated(updated); setAddAdminId('');
            notify(`User ${id} promoted to Admin ✅`);
        } catch (e) { notify('Failed: ' + e.message, true); }
    };

    const handleRemoveAdmin = async () => {
        const id = parseInt(removeAdminId);
        if (!id) return notify('Enter valid ID', true);
        try {
            const updated = await removeGroupAdmins(dialogId, [id]);
            onUpdated(updated); setRemoveAdminId('');
            notify(`User ${id} demoted ✅`);
        } catch (e) { notify('Failed: ' + e.message, true); }
    };

    const handleTransferOwnership = async () => {
        const id = parseInt(newOwnerId);
        if (!id) return notify('Enter valid ID', true);
        if (!window.confirm(`Transfer ownership to user ${id}? You will no longer be the owner.`)) return;
        try {
            const updated = await transferGroupOwnership(dialogId, id);
            onUpdated(updated); setNewOwnerId('');
            notify(`Ownership transferred to ${id} ✅`);
        } catch (e) { notify('Failed: ' + e.message, true); }
    };

    const handleDeleteOrLeave = async () => {
        const action = isOwner ? 'Delete Group for everyone' : 'Leave Group';
        const warning = isOwner
            ? 'This will delete the group and history for ALL members. Irreversible!'
            : 'You will no longer be able to see this group or its messages.';

        if (!window.confirm(`Are you sure you want to ${action}?\n\n${warning}`)) return;

        try {
            await deleteDialog(dialogId);
            onDeleted(dialogId);
            onClose();
        } catch (e) {
            notify('Failed: ' + e.message, true);
        }
    };

    return (
        <div className="gs-overlay" onClick={onClose}>
            <div className="gs-panel" onClick={e => e.stopPropagation()}>
                <div className="gs-header">
                    <h3>Group Settings</h3>
                    <button className="gs-close" onClick={onClose}><X size={20} /></button>
                </div>

                {status && <div className="gs-toast success">{status}</div>}
                {error && <div className="gs-toast error">{error}</div>}

                {/* ── Meta ── */}
                <Section title="Group Info" icon={<Edit2 size={14} />}>
                    <label>Name</label>
                    <input className="gs-input" value={name} onChange={e => setName(e.target.value)} placeholder="Group name" />
                    <label>Description</label>
                    <input className="gs-input" value={description} onChange={e => setDescription(e.target.value)} placeholder="Group description" />
                    <button className="gs-btn primary" onClick={handleMetaSave} disabled={metaSaving}>
                        <Save size={14} /> {metaSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                </Section>

                {/* ── Members ── */}
                <Section title="Members" icon={<UserPlus size={14} />}>
                    <div className="gs-member-list">
                        {dialog.occupants_ids?.map(id => {
                            const user = users[id];
                            const displayName = user ? (user.full_name || user.login) : `User ${id}`;
                            const initials = user ? (user.full_name?.charAt(0) || user.login?.charAt(0)) : id.toString().slice(-2);

                            return (
                                <div key={id} className="gs-member-row">
                                    <div className="gs-member-avatar">{initials}</div>
                                    <span className="gs-member-id">
                                        {displayName}
                                        {id === ownerId && <span className="gs-badge owner">Owner</span>}
                                        {admins.includes(id) && <span className="gs-badge admin">Admin</span>}
                                        {id === parseInt(currentUserId) && <span className="gs-badge you">You</span>}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                    <label>Add Member</label>
                    <div className="gs-row">
                        <input className="gs-input" type="number" value={addMemberId} onChange={e => setAddMemberId(e.target.value)} placeholder="User ID" />
                        <button className="gs-btn primary sm" onClick={handleAddMember}><UserPlus size={14} /></button>
                    </div>
                    <label>Remove Member</label>
                    <div className="gs-row">
                        <input className="gs-input" type="number" value={removeMemberId} onChange={e => setRemoveMemberId(e.target.value)} placeholder="User ID" />
                        <button className="gs-btn danger sm" onClick={handleRemoveMember}><UserMinus size={14} /></button>
                    </div>
                </Section>

                {/* ── Admins ── */}
                <Section title="Admins" icon={<ShieldPlus size={14} />}>
                    <label>Promote to Admin</label>
                    <div className="gs-row">
                        <input className="gs-input" type="number" value={addAdminId} onChange={e => setAddAdminId(e.target.value)} placeholder="User ID" />
                        <button className="gs-btn primary sm" onClick={handleAddAdmin}><ShieldPlus size={14} /></button>
                    </div>
                    <label>Demote Admin</label>
                    <div className="gs-row">
                        <input className="gs-input" type="number" value={removeAdminId} onChange={e => setRemoveAdminId(e.target.value)} placeholder="User ID" />
                        <button className="gs-btn danger sm" onClick={handleRemoveAdmin}><ShieldMinus size={14} /></button>
                    </div>
                </Section>

                {/* ── Ownership — owner only ── */}
                {isOwner && (
                    <Section title="Transfer Ownership" icon={<Crown size={14} />}>
                        <p className="gs-warning">⚠️ This is irreversible. You will lose owner privileges.</p>
                        <div className="gs-row">
                            <input className="gs-input" type="number" value={newOwnerId} onChange={e => setNewOwnerId(e.target.value)} placeholder="New owner ID" />
                            <button className="gs-btn danger sm" onClick={handleTransferOwnership}><Crown size={14} /></button>
                        </div>
                    </Section>
                )}

                {/* ── Danger Zone ── */}
                <div className="gs-danger-zone">
                    <button className="gs-btn danger full" onClick={handleDeleteOrLeave}>
                        {isOwner ? 'Delete Group for Everyone' : 'Leave Group'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default GroupSettingsPanel;
