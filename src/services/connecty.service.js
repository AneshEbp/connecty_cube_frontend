import ConnectyCube from 'connectycube';

// App Credentials
const CREDENTIALS = {
    appId: 10701,
    authKey: 'B0B360B9-CAE4-42B3-B454-9A0C12343462'
};

ConnectyCube.init(CREDENTIALS);

/** Resume session & connect to chat */
export const resumeCCSession = (ccUserId, ccSessionToken) => {
    return new Promise((resolve, reject) => {
        ConnectyCube.service.setSession({ token: ccSessionToken, user_id: ccUserId });

        if (ConnectyCube.chat.isConnected) {
            console.log("Chat already connected ✅");
            return resolve();
        }

        ConnectyCube.chat.connect({ userId: ccUserId, password: ccSessionToken })
            .then(() => { console.log("Connected ✅"); resolve(); })
            .catch((err) => { console.error("Connection error:", err); reject(err); });
    });
};

/** Setup global listeners */
export const setupGlobalListeners = (callbacks) => {
    if (!ConnectyCube.chat) return;

    ConnectyCube.chat.onMessageListener = callbacks.onMessage;

    ConnectyCube.chat.onReconnect = () => {
        console.log("Reconnected 🔄");
        if (callbacks.onReconnect) callbacks.onReconnect();
    };
};

/** Upload file to ConnectyCube storage */
export const uploadFile = (fileObject) => {
    return ConnectyCube.storage.createAndUpload({
        file: fileObject,
        name: fileObject.name,
        type: fileObject.type,
        size: fileObject.size,
        public: false
    });
};

/** Send chat message with optional attachment */
export const sendChatMessage = (recipientOrDialogId, dialogId, body, isGroup = false, attachment = null) => {
    const extension = { save_to_history: 1 };

    // dialog_id in extension is only for private (type 3) chats;
    // for groupchat (MUC) the room is identified by the JID, not this field
    if (!isGroup) {
        extension.dialog_id = dialogId;
    }

    if (attachment) {
        extension.attachments = [{
            uid: attachment.uid,
            type: attachment.contentType.split('/')[0]
        }];
    }

    const message = {
        type: isGroup ? 'groupchat' : 'chat',
        body: body || 'Sent an attachment',
        extension
    };

    if (ConnectyCube.chat) {
        ConnectyCube.chat.send(recipientOrDialogId, message);
        return true;
    }
    return false;
};

/** Create a private 1-1 dialog (type 3) */
export const createPrivateDialog = (opponentId) => {
    return ConnectyCube.chat.dialog.create({
        type: 3,
        occupants_ids: [opponentId]
    });
};

/**
 * Create a group dialog (type 2)
 * @param {string} name - Group name
 * @param {number[]} memberIds - Array of user IDs (excluding self)
 */
export const createGroupDialog = (name, memberIds) => {
    return ConnectyCube.chat.dialog.create({
        type: 2,
        name: name,
        occupants_ids: memberIds
    });
};

/** Join a group chat room (XMPP MUC) */
export const joinGroup = (dialogId) => {
    return ConnectyCube.chat.muc.join(dialogId);
};

/** Update group name / description / photo */
export const updateGroupMeta = (dialogId, params) => {
    return ConnectyCube.chat.dialog.update(dialogId, params);
};

/** Add members to a group */
export const addGroupMembers = (dialogId, userIds) => {
    return ConnectyCube.chat.dialog.update(dialogId, {
        push_all: { occupants_ids: userIds }
    });
};

/** Remove members from a group */
export const removeGroupMembers = (dialogId, userIds) => {
    return ConnectyCube.chat.dialog.update(dialogId, {
        pull_all: { occupants_ids: userIds }
    });
};

/** Promote users to admin */
export const addGroupAdmins = (dialogId, userIds) => {
    return ConnectyCube.chat.dialog.addAdmins(dialogId, userIds);
};

/** Demote admins */
export const removeGroupAdmins = (dialogId, userIds) => {
    return ConnectyCube.chat.dialog.removeAdmins(dialogId, userIds);
};

/** Transfer ownership to another user */
export const transferGroupOwnership = (dialogId, newOwnerId) => {
    return ConnectyCube.chat.dialog.update(dialogId, { user_id: newOwnerId });
};

/** Fetch users by their IDs */
export const fetchUsersByIds = (userIds) => {
    return ConnectyCube.users.get({
        per_page: 100,
        page: 1,
        filter: {
            field: 'id',
            param: 'in',
            value: userIds
        }
    });
};

/** Delete a dialog (or leave if participant) */
export const deleteDialog = (dialogId) => {
    return ConnectyCube.chat.dialog.delete(dialogId);
};

export default ConnectyCube;
