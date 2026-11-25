import { db } from './firebase.js';
import { collection, doc, getDocs, updateDoc } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import { logAction } from './audit-log.js';

document.addEventListener('DOMContentLoaded', async function () {
    const tableBody = document.querySelector('#partner-request-list');
    if (!tableBody) return;

    function normalizeStatus(value) {
        return String(value || '').trim().toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[_-]+/g, ' ')
            .replace(/\s+/g, ' ');
    }

    function isPending(documentRecord) {
        const status = normalizeStatus(
            documentRecord.statutValidation || documentRecord.validationStatut ||
            documentRecord.validation_status || documentRecord.statut_validation ||
            documentRecord.etatValidation || documentRecord.status || documentRecord.statut
        );
        return !status || [
            'attente', 'en attente', 'en attente validation', 'en attente de validation',
            'a valider', 'pending', 'pending validation', 'pending review', 'submitted', 'soumis'
        ].includes(status);
    }

    function getPartnerName(documentRecord) {
        const partner = documentRecord.partenaire;
        if (typeof partner === 'string') return partner;
        return documentRecord.organisme || documentRecord.nomPartenaire ||
            documentRecord.nom_partenaire || documentRecord.assureur ||
            documentRecord.centre || partner?.nom_entreprise || partner?.nom || 'Partenaire';
    }

    function createCell(value) {
        const cell = document.createElement('td');
        cell.textContent = value || '—';
        return cell;
    }

    function showMessage(message) {
        const row = document.createElement('tr');
        const cell = createCell(message);
        cell.colSpan = 5;
        cell.style.textAlign = 'center';
        row.appendChild(cell);
        tableBody.replaceChildren(row);
    }

    function createRequestRow(documentRecord) {
        const row = document.createElement('tr');
        row.dataset.documentId = documentRecord.id;
        const statusCell = document.createElement('td');
        const statusBadge = document.createElement('span');
        statusBadge.className = 'prototype-status prototype-status--orange';
        statusBadge.textContent = 'En attente';
        statusCell.appendChild(statusBadge);
        row.append(
            createCell(getPartnerName(documentRecord)),
            createCell(documentRecord.matricule || documentRecord.plaque || '—'),
            createCell(documentRecord.type || 'Document'),
            statusCell
        );

        const actionCell = document.createElement('td');
        const button = document.createElement('button');
        button.className = 'prototype-button';
        button.type = 'button';
        button.dataset.validateDocument = documentRecord.id;
        button.textContent = 'Valider';
        actionCell.appendChild(button);
        row.appendChild(actionCell);
        return row;
    }

    tableBody.addEventListener('click', async function (event) {
        const button = event.target.closest('[data-validate-document]');
        if (!button || button.disabled) return;
        const documentId = button.dataset.validateDocument;
        const row = button.closest('tr');

        button.disabled = true;
        button.textContent = 'Validation...';
        try {
            await updateDoc(doc(db, 'documents', documentId), {
                statutValidation: 'valide',
                dateValidation: new Date()
            });
            await logAction(
                'Validation',
                'Document',
                `${row?.children[1]?.textContent || 'Plaque inconnue'} — document ${row?.children[2]?.textContent || 'Document'}`
            );
            const status = row?.querySelector('.prototype-status');
            if (status) {
                status.className = 'prototype-status prototype-status--green';
                status.textContent = 'Validé';
            }
            button.textContent = 'Validé';
        } catch (error) {
            console.error('Erreur lors de la validation du document :', error);
            window.alert('Impossible de valider ce document. Vérifiez la connexion et les autorisations Firebase.');
            button.disabled = false;
            button.textContent = 'Valider';
        }
    });

    tableBody.replaceChildren(createMessage('Chargement des documents à valider...'));
    try {
        const snapshot = await getDocs(collection(db, 'documents'));
        const pendingDocuments = snapshot.docs
            .map((documentSnapshot) => ({ id: documentSnapshot.id, ...documentSnapshot.data() }))
            .filter(isPending);

        if (!pendingDocuments.length) {
            showMessage('Aucun document en attente de validation.');
            return;
        }
        tableBody.replaceChildren(...pendingDocuments.map(createRequestRow));
    } catch (error) {
        console.error('Erreur lors du chargement des documents à valider :', error);
        showMessage('Impossible de charger les documents à valider.');
    }
});
