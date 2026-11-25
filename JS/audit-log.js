import { auth, db } from './firebase.js';
import { addDoc, collection } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

function getStoredUserEmail() {
    try {
        const user = JSON.parse(localStorage.getItem('kapitrans-user') || 'null');
        return user?.email || '';
    } catch (error) {
        console.warn('Impossible de lire l’utilisateur pour le journal d’audit.', error);
        return '';
    }
}

function getActionType(action) {
    const value = String(action || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    if (value.includes('signalement')) return 'report';
    if (value.includes('suppression') || value.includes('delete')) return 'delete';
    if (value.includes('validation') || value.includes('approve')) return 'validation';
    if (value.includes('modification') || value.includes('update')) return 'update';
    if (value.includes('recherche') || value.includes('search')) return 'search';
    if (value.includes('creation') || value.includes('ajout') || value.includes('create')) return 'create';
    return 'update';
}

async function writeAuditEntry({ actionType, action, entite, details }) {
    const date = new Date();
    try {
        await addDoc(collection(db, 'audit'), {
            date,
            timestamp: date.toISOString(),
            utilisateur: auth.currentUser?.email || getStoredUserEmail() || 'Utilisateur non identifié',
            uid: auth.currentUser?.uid || '',
            actionType: actionType || getActionType(action),
            action: action || 'Action',
            entite: entite || 'Système',
            details: details || ''
        });
        return true;
    } catch (error) {
        console.error('Impossible d’enregistrer l’action dans le journal d’audit.', error);
        return false;
    }
}

export async function logAction(action, entite, details) {
    return writeAuditEntry({
        actionType: getActionType(action),
        action,
        entite,
        details
    });
}

export async function logAudit({ actionType, action, entite, details }) {
    return writeAuditEntry({ actionType, action, entite, details });
}

if (typeof window !== 'undefined') {
    window.logAction = logAction;
}
