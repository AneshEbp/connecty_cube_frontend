import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Search, Send, MoreVertical, Phone, Video, Paperclip, LogOut,
    Plus, MessageSquare, FileIcon, X, Play, Download, ZoomIn, Users, User, Settings
} from 'lucide-react';
import ConnectyCube, {
    resumeCCSession, createPrivateDialog, createGroupDialog, joinGroup,
    sendChatMessage, uploadFile, setupGlobalListeners
} from '../services/connecty.service';
import GroupSettingsPanel from '../components/GroupSettingsPanel';
import '../styles/Dashboard.css';

const DashboardPage = () => {
    const [currentUser, setCurrentUser] = useState(null);
    const [dialogs, setDialogs] = useState([]);
    const [activeDialog, setActiveDialog] = useState(null);
    const [messages, setMessages] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [selectedFile, setSelectedFile] = useState(null);
    const [lightboxUrl, setLightboxUrl] = useState(null);
    const [showGroupSettings, setShowGroupSettings] = useState(false);
    const [addPanel, setAddPanel] = useState(null);
    const [privateId, setPrivateId] = useState('');
    const [groupName, setGroupName] = useState('');
    const [groupMemberInput, setGroupMemberInput] = useState('');
    const [groupMembers, setGroupMembers] = useState([]);

    const messagesEndRef = useRef(null);
    const fileInputRef = useRef(null);
    // Use a ref so listeners always see the current activeDialog without stale closure
    const activeDialogRef = useRef(null);
    const currentUserRef = useRef(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // ── Run ONCE on mount ──────────────────────────────────────────
    useEffect(() => {
        const user = JSON.parse(localStorage.getItem('user'));
        const ccUserId = localStorage.getItem('ccUserId');
        const ccSession = localStorage.getItem('ccSession');

        if (!user || !ccUserId || !ccSession) {
            window.location.href = '/login';
            return;
        }

        const userWithId = { ...user, ccUserId };
        setCurrentUser(userWithId);
        currentUserRef.current = userWithId;

        // Register listeners once — use ref so callback always has fresh dialog
        setupGlobalListeners({
            onMessage: (userId, message) => {
                const ownId = parseInt(localStorage.getItem('ccUserId'));
                if (parseInt(userId) === ownId) return; // skip own echo in MUC

                const current = activeDialogRef.current;
                if (current) {
                    const msgDialogId =
                        message.extension?.dialog_id ||
                        message.dialog_id ||
                        message.from_dialog_id;
                    if (msgDialogId === current._id) {
                        const msgItem = {
                            id: message.id || Date.now(),
                            sender: 'incoming',
                            text: message.body,
                            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        };
                        if (message.extension?.attachments?.length) {
                            const a = message.extension.attachments[0];
                            msgItem.attachment = { uid: a.uid, type: a.type, url: ConnectyCube.storage.privateUrl(a.uid) };
                        }
                        setMessages(prev => [...prev, msgItem]);
                    }
                }
                fetchDialogs();
            },
            onReconnect: () => fetchDialogs()
        });

        // Connect session then load dialogs
        resumeCCSession(parseInt(ccUserId), ccSession)
            .then(() => fetchDialogs())
            .catch(err => console.error('Session resume failed:', err));
    }, []); // ← empty deps, runs once

    const fetchDialogs = useCallback(() => {
        setLoading(true);
        ConnectyCube.chat.dialog.list()
            .then(r => { setDialogs(r.items); setLoading(false); })
            .catch(() => setLoading(false));
    }, []);

    const isGroup = (dialog) => dialog?.type === 2;

    const getOpponentId = (dialog) => {
        const uid = currentUserRef.current?.ccUserId;
        return dialog?.occupants_ids?.find(id => id !== parseInt(uid));
    };

    const handleSelectDialog = useCallback(async (dialog) => {
        // Update both state and ref
        setActiveDialog(dialog);
        activeDialogRef.current = dialog;
        setMessages([]);

        // Fire-and-forget — don't await joinGroup; a hanging MUC join would block message.list
        if (isGroup(dialog)) {
            joinGroup(dialog._id).catch(() => { /* already joined or failed — ok */ });
        }

        // Fetch history immediately without waiting for MUC join to settle
        try {
            const result = await ConnectyCube.chat.message.list({
                chat_dialog_id: dialog._id,
                sort_desc: 'date_sent',
                limit: 50,
                skip: 0
            });
            const uid = currentUserRef.current?.ccUserId;
            const arr = result.items.map(msg => {
                const m = {
                    id: msg._id,
                    sender: msg.sender_id === parseInt(uid) ? 'outgoing' : 'incoming',
                    text: msg.body || msg.message,
                    time: new Date(msg.date_sent * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                };
                if (msg.attachments?.[0]) {
                    m.attachment = {
                        uid: msg.attachments[0].uid,
                        type: msg.attachments[0].type,
                        url: ConnectyCube.storage.privateUrl(msg.attachments[0].uid)
                    };
                }
                return m;
            }).reverse();
            setMessages(arr);
        } catch (err) {
            console.error('History fetch error:', err);
        }
    }, []);

    const handleSend = useCallback(async (e) => {
        e.preventDefault();
        const dialog = activeDialogRef.current;
        if ((!newMessage.trim() && !selectedFile) || !dialog) return;

        const group = isGroup(dialog);
        const dest = group ? dialog._id : getOpponentId(dialog);

        let attachment = null;
        if (selectedFile) {
            setUploading(true);
            try {
                const result = await uploadFile(selectedFile);
                attachment = { uid: result.uid, contentType: selectedFile.type };
            } catch (err) {
                alert('Upload failed: ' + err.message);
                setUploading(false);
                return;
            }
        }

        const sent = sendChatMessage(dest, dialog._id, newMessage, group, attachment);
        if (sent) {
            const localMsg = {
                id: Date.now(),
                sender: 'outgoing',
                text: attachment ? (newMessage || null) : newMessage,
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            };
            if (attachment) {
                localMsg.attachment = {
                    uid: attachment.uid,
                    type: selectedFile.type.split('/')[0],
                    url: ConnectyCube.storage.privateUrl(attachment.uid)
                };
            }
            setMessages(prev => [...prev, localMsg]);
            setNewMessage('');
            setSelectedFile(null);
        }
        setUploading(false);
    }, [newMessage, selectedFile]);

    const handleStartPrivate = async (e) => {
        e.preventDefault();
        const id = parseInt(privateId);
        if (!id) return alert('Enter valid User ID');
        try {
            const dialog = await createPrivateDialog(id);
            setAddPanel(null); setPrivateId('');
            fetchDialogs();
            handleSelectDialog(dialog);
        } catch (err) { alert('Error: ' + err.message); }
    };

    const addGroupMember = () => {
        const id = parseInt(groupMemberInput);
        if (!id || groupMembers.includes(id)) return;
        setGroupMembers(prev => [...prev, id]);
        setGroupMemberInput('');
    };

    const handleCreateGroup = async (e) => {
        e.preventDefault();
        if (!groupName.trim() || groupMembers.length === 0) return alert('Enter group name and at least one member');
        try {
            const dialog = await createGroupDialog(groupName, groupMembers);
            // Fire-and-forget — same as handleSelectDialog, don't block on MUC join
            joinGroup(dialog._id).catch(() => { });
            // Clear form and refresh sidebar immediately
            setAddPanel(null); setGroupName(''); setGroupMembers([]);
            fetchDialogs();
            handleSelectDialog(dialog);
        } catch (err) { alert('Error: ' + err.message); }
    };

    const handleLogout = () => {
        if (ConnectyCube.chat.isConnected) ConnectyCube.chat.disconnect();
        localStorage.clear();
        window.location.href = '/login';
    };

    // When group settings saves changes, update the active dialog state
    const handleGroupUpdated = useCallback((updatedDialog) => {
        setActiveDialog(updatedDialog);
        activeDialogRef.current = updatedDialog;
        // Also refresh the sidebar list
        fetchDialogs();
    }, [fetchDialogs]);

    const handleDialogDeleted = useCallback((deletedId) => {
        setDialogs(prev => prev.filter(d => d._id !== deletedId));
        if (activeDialogRef.current?._id === deletedId) {
            setActiveDialog(null);
            activeDialogRef.current = null;
            setMessages([]);
        }
    }, []);

    return (
        <div className="dashboard-container">
            {/* === SIDEBAR === */}
            <aside className="sidebar">
                <div className="sidebar-header">
                    <div className="sidebar-title-row">
                        <h2>Chats</h2>
                        <div className="add-btns">
                            <button className={`icon-pill ${addPanel === 'private' ? 'active' : ''}`} onClick={() => setAddPanel(addPanel === 'private' ? null : 'private')} title="New Direct Chat">
                                <User size={15} />
                            </button>
                            <button className={`icon-pill ${addPanel === 'group' ? 'active' : ''}`} onClick={() => setAddPanel(addPanel === 'group' ? null : 'group')} title="New Group Chat">
                                <Users size={15} />
                            </button>
                        </div>
                    </div>

                    {addPanel === 'private' && (
                        <form onSubmit={handleStartPrivate} className="add-panel">
                            <label className="panel-label"><User size={13} /> Direct Chat</label>
                            <input type="number" placeholder="User ID..." value={privateId} onChange={e => setPrivateId(e.target.value)} className="input-field" />
                            <button type="submit" className="btn-primary">Start Chat</button>
                        </form>
                    )}

                    {addPanel === 'group' && (
                        <form onSubmit={handleCreateGroup} className="add-panel">
                            <label className="panel-label"><Users size={13} /> New Group</label>
                            <input type="text" placeholder="Group name..." value={groupName} onChange={e => setGroupName(e.target.value)} className="input-field" />
                            <div className="member-input-row">
                                <input type="number" placeholder="Add member ID..." value={groupMemberInput} onChange={e => setGroupMemberInput(e.target.value)} className="input-field" onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addGroupMember())} />
                                <button type="button" className="btn-icon" onClick={addGroupMember}><Plus size={16} /></button>
                            </div>
                            {groupMembers.length > 0 && (
                                <div className="member-chips">
                                    {groupMembers.map(id => (
                                        <span key={id} className="member-chip">
                                            {id}
                                            <X size={11} onClick={() => setGroupMembers(prev => prev.filter(m => m !== id))} />
                                        </span>
                                    ))}
                                </div>
                            )}
                            <button type="submit" className="btn-primary">Create Group</button>
                        </form>
                    )}

                    <div className="search-wrapper">
                        <Search size={16} />
                        <input type="text" placeholder="Search..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                    </div>
                </div>

                <div className="chat-list">
                    {loading ? (
                        <div className="loading-state"><div className="loader"></div></div>
                    ) : dialogs.length > 0 ? (
                        dialogs
                            .filter(d => d.name?.toLowerCase().includes(searchTerm.toLowerCase()))
                            .map(dialog => (
                                <div key={dialog._id} className={`chat-item ${activeDialog?._id === dialog._id ? 'active' : ''}`} onClick={() => handleSelectDialog(dialog)}>
                                    <div className={`avatar ${isGroup(dialog) ? 'group-avatar' : ''}`}>
                                        {isGroup(dialog) ? <Users size={16} /> : (dialog.name?.charAt(0) || 'U')}
                                    </div>
                                    <div className="chat-info">
                                        <div className="chat-name">{dialog.name || 'Private Chat'}</div>
                                        <div className="chat-last-msg">{dialog.last_message || (isGroup(dialog) ? 'Group chat' : 'No messages yet')}</div>
                                    </div>
                                </div>
                            ))
                    ) : <div className="empty-state">No chats yet</div>}
                </div>

                <div className="sidebar-footer">
                    <div className="user-profile">
                        <div className="avatar">{currentUser?.firstName?.charAt(0)}</div>
                        <div>
                            <div className="user-name">{currentUser?.firstName}</div>
                            <div className="user-id">ID: {currentUser?.ccUserId}</div>
                        </div>
                    </div>
                    <LogOut size={18} className="logout-btn" onClick={handleLogout} />
                </div>
            </aside>

            {/* === CHAT AREA === */}
            <main className="chat-area">
                {activeDialog ? (
                    <>
                        <header className="chat-header">
                            <div className="chat-user-info">
                                <div className={`avatar ${isGroup(activeDialog) ? 'group-avatar' : ''}`}>
                                    {isGroup(activeDialog) ? <Users size={16} /> : activeDialog.name?.charAt(0)}
                                </div>
                                <div>
                                    <div className="chat-name">{activeDialog.name || 'Private Chat'}</div>
                                    {isGroup(activeDialog) && (
                                        <div className="chat-meta">{activeDialog.occupants_ids?.length} members</div>
                                    )}
                                </div>
                            </div>
                            <div className="chat-actions">
                                <Phone size={20} /><Video size={20} />
                                {isGroup(activeDialog) && (
                                    <Settings
                                        size={20}
                                        className="icon-btn"
                                        title="Group Settings"
                                        onClick={() => setShowGroupSettings(true)}
                                    />
                                )}
                                <MoreVertical size={20} />
                            </div>
                        </header>

                        <div className="messages-container">
                            {messages.map(msg => (
                                <div key={msg.id} className={`message-bubble ${msg.sender}`}>
                                    {msg.attachment && (
                                        <div className="attachment-content">
                                            {msg.attachment.type === 'image' && (
                                                <div className="image-wrapper">
                                                    <img src={msg.attachment.url} alt="" className="chat-image" onDoubleClick={() => setLightboxUrl(msg.attachment.url)} title="Double-click to enlarge" />
                                                    <div className="img-actions">
                                                        <ZoomIn size={14} className="img-action-btn" onClick={() => setLightboxUrl(msg.attachment.url)} />
                                                        <a href={msg.attachment.url} download className="img-action-btn"><Download size={14} /></a>
                                                    </div>
                                                </div>
                                            )}
                                            {msg.attachment.type === 'video' && (
                                                <div className="video-placeholder"><Play size={22} /> <span>Video</span></div>
                                            )}
                                            {msg.attachment.type !== 'image' && msg.attachment.type !== 'video' && (
                                                <a href={msg.attachment.url} download className="attachment-link"><Download size={15} /> Download File</a>
                                            )}
                                        </div>
                                    )}
                                    {msg.text && msg.attachment?.type !== 'image' && <div className="text-content">{msg.text}</div>}
                                    <div className="message-time">{msg.time}</div>
                                </div>
                            ))}
                            <div ref={messagesEndRef} />
                        </div>

                        {lightboxUrl && (
                            <div className="lightbox-overlay" onClick={() => setLightboxUrl(null)}>
                                <div className="lightbox-box" onClick={e => e.stopPropagation()}>
                                    <button className="lightbox-close" onClick={() => setLightboxUrl(null)}><X size={22} /></button>
                                    <a href={lightboxUrl} download className="lightbox-download"><Download size={18} /> Download</a>
                                    <img src={lightboxUrl} alt="Preview" className="lightbox-img" />
                                </div>
                            </div>
                        )}

                        {showGroupSettings && isGroup(activeDialog) && (
                            <GroupSettingsPanel
                                dialog={activeDialog}
                                currentUserId={currentUser?.ccUserId}
                                onClose={() => setShowGroupSettings(false)}
                                onUpdated={handleGroupUpdated}
                                onDeleted={handleDialogDeleted}
                            />
                        )}

                        <form className="chat-input-area" onSubmit={handleSend}>
                            {selectedFile && (
                                <div className="file-preview-strip">
                                    <FileIcon size={13} />
                                    <span>{selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                                    <X size={13} className="remove-file" onClick={() => setSelectedFile(null)} />
                                </div>
                            )}
                            <div className="input-container">
                                <Paperclip size={20} className="icon-btn" onClick={() => fileInputRef.current.click()} />
                                <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={e => setSelectedFile(e.target.files[0])} />
                                <input
                                    type="text"
                                    placeholder={uploading ? 'Uploading...' : isGroup(activeDialog) ? 'Message the group...' : 'Type a message...'}
                                    value={newMessage}
                                    onChange={e => setNewMessage(e.target.value)}
                                    disabled={uploading}
                                />
                                <button type="submit" className="send-btn" disabled={uploading}><Send size={18} /></button>
                            </div>
                        </form>
                    </>
                ) : (
                    <div className="empty-chat">
                        <MessageSquare size={56} opacity={0.4} />
                        <h2>Select a chat</h2>
                        <p>Pick a conversation or start a new one</p>
                    </div>
                )}
            </main>
        </div>
    );
};

export default DashboardPage;
