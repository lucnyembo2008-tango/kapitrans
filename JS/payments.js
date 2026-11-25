import { db } from './firebase.js';
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

document.addEventListener('DOMContentLoaded', function () {
    const tableBody = document.getElementById('payments-table-body');
    const totalElement = document.querySelector('[data-payment-total]');
    const insurersElement = document.querySelector('[data-payment-insurers]');
    const stateElement = document.querySelector('[data-payment-state]');
    const kapitransElement = document.querySelector('[data-payment-kapitrans]');
    if (!tableBody) return;

    const formatAmount = (amount) => `${new Intl.NumberFormat('fr-FR', {
        maximumFractionDigits: 2
    }).format(amount)} FC`;

    function normalizeStatus(status) {
        return String(status || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function parseAmount(value) {
        const amount = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
        return Number.isFinite(amount) ? amount : null;
    }

    function createMessageRow(message, type) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 4;
        cell.className = `payments-table-message payments-table-message--${type}`;
        cell.style.textAlign = 'center';
        cell.textContent = message;
        row.appendChild(cell);
        return row;
    }

    function createTransactionRow(transaction) {
        const row = document.createElement('tr');
        const amount = parseAmount(transaction.montant);
        const status = String(transaction.statut || '').trim();
        const normalizedStatus = normalizeStatus(status);
        const cells = [
            transaction.id || '—',
            transaction.plaque || transaction.matricule || '—',
            amount === null ? '—' : formatAmount(amount)
        ];

        cells.forEach((value) => {
            const cell = document.createElement('td');
            cell.textContent = String(value);
            row.appendChild(cell);
        });

        const statusCell = document.createElement('td');
        const isPaid = ['paye', 'payee'].includes(normalizedStatus);
        const isUnpaid = ['impaye', 'impayee'].includes(normalizedStatus);
        if (isPaid || isUnpaid) {
            const badge = document.createElement('span');
            badge.className = `badge ${isPaid ? 'up' : 'down'}`;
            badge.textContent = isPaid ? 'Payé' : 'Impayé';
            statusCell.appendChild(badge);
        } else {
            statusCell.textContent = status || '—';
        }
        row.appendChild(statusCell);
        return row;
    }

    function renderTotals(total) {
        if (totalElement) totalElement.textContent = formatAmount(total);
        if (insurersElement) insurersElement.textContent = formatAmount(total * 0.75);
        if (stateElement) stateElement.textContent = formatAmount(total * 0.20);
        if (kapitransElement) kapitransElement.textContent = formatAmount(total * 0.05);
    }

    async function loadTransactions() {
        tableBody.replaceChildren(createMessageRow('Chargement des transactions...', 'loading'));
        try {
            const snapshot = await getDocs(collection(db, 'transactions'));
            const transactions = snapshot.docs.map((transactionDocument) => ({
                ...transactionDocument.data(),
                id: transactionDocument.id
            }));
            const totalCollected = transactions.reduce((total, transaction) => {
                if (!['paye', 'payee'].includes(normalizeStatus(transaction.statut))) return total;
                const amount = parseAmount(transaction.montant);
                return amount === null ? total : total + amount;
            }, 0);

            renderTotals(totalCollected);
            if (!transactions.length) {
                tableBody.replaceChildren(createMessageRow('Aucune transaction enregistrée', 'empty'));
                return;
            }

            tableBody.replaceChildren(...transactions.map(createTransactionRow));
        } catch (error) {
            console.error('Erreur lors du chargement des transactions :', error);
            tableBody.replaceChildren(createMessageRow(
                'Impossible de charger les transactions depuis Firestore.',
                'error'
            ));
        }
    }

    loadTransactions();
});
