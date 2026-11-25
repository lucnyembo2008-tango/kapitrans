import { db } from './firebase.js';
import { collection, doc, getDocs, updateDoc } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

document.addEventListener('DOMContentLoaded', function () {
    const tableBody = document.getElementById('blacklist-vehicle-list');
    const feedback = document.getElementById('blacklist-feedback');
    if (!tableBody) return;

    const columnCount = 5;

    function showFeedback(message, type) {
        if (!feedback) return;
        feedback.textContent = message;
        feedback.className = `blacklist-feedback blacklist-feedback--${type}`;
        feedback.hidden = false;
    }

    function createMessageRow(message, type) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = columnCount;
        cell.className = `blacklist-table-message blacklist-table-message--${type}`;
        cell.textContent = message;
        row.appendChild(cell);
        return row;
    }

    function createEmptyStateRow() {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        const emptyState = document.createElement('div');
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const shield = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const checkmark = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const message = document.createElement('p');

        cell.colSpan = columnCount;
        cell.className = 'blacklist-table-message';
        emptyState.className = 'blacklist-empty-state';
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('class', 'blacklist-empty-icon');
        icon.setAttribute('aria-hidden', 'true');
        shield.setAttribute('d', 'M12 3 4.5 6v5.3c0 4.5 3.2 7.7 7.5 9.7 4.3-2 7.5-5.2 7.5-9.7V6L12 3Z');
        checkmark.setAttribute('d', 'm9 12 2 2 4-4');
        icon.append(shield, checkmark);
        message.className = 'blacklist-empty-message';
        message.textContent = 'Aucun véhicule signalé pour le moment.';
        emptyState.append(icon, message);
        cell.appendChild(emptyState);
        row.appendChild(cell);
        return row;
    }

    function normalizeStatus(status) {
        return String(status || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    async function removeVehicleFromBlacklist(vehicle, row, button) {
        if (!window.confirm(`Retirer le véhicule ${vehicle.plaque || vehicle.matricule || 'sans plaque'} de la liste ?`)) {
            return;
        }

        button.disabled = true;
        button.textContent = 'Mise à jour...';
        try {
            await updateDoc(doc(db, 'vehicules_dgi', vehicle.id), { statut: 'Vert' });
            row.remove();
            showFeedback('Le véhicule a été retiré de la liste.', 'success');
            if (!tableBody.querySelector('tr[data-vehicle-id]')) {
                tableBody.replaceChildren(createEmptyStateRow());
            }
        } catch (error) {
            console.error('Erreur lors du retrait du véhicule de la blacklist :', error);
            showFeedback('Impossible de retirer ce véhicule. Vérifiez la connexion et les autorisations Firebase.', 'error');
            button.disabled = false;
            button.textContent = 'Retirer de la liste';
        }
    }

    function createVehicleRow(vehicle) {
        const row = document.createElement('tr');
        row.dataset.vehicleId = vehicle.id;

        const plate = document.createElement('td');
        const plateValue = document.createElement('span');
        plateValue.className = 'blacklist-plate';
        plateValue.textContent = vehicle.plaque || vehicle.matricule || '—';
        plate.appendChild(plateValue);

        const make = document.createElement('td');
        make.textContent = vehicle.marque || '—';

        const reason = document.createElement('td');
        reason.textContent = vehicle.motif || 'Signalé volé / Impayé';

        const status = document.createElement('span');
        status.className = 'blacklist-status-badge';
        status.textContent = 'Noir';
        const statusCell = document.createElement('td');
        statusCell.appendChild(status);

        const actionCell = document.createElement('td');
        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'blacklist-remove-button';
        removeButton.textContent = 'Retirer de la liste';
        removeButton.addEventListener('click', function () {
            removeVehicleFromBlacklist(vehicle, row, removeButton);
        });
        actionCell.appendChild(removeButton);

        row.append(plate, make, reason, statusCell, actionCell);
        return row;
    }

    async function loadBlacklist() {
        tableBody.replaceChildren(createMessageRow('Chargement des véhicules signalés...', 'loading'));
        try {
            const snapshot = await getDocs(collection(db, 'vehicules_dgi'));
            const stolenVehicles = snapshot.docs
                .map((vehicleDocument) => ({ id: vehicleDocument.id, ...vehicleDocument.data() }))
                .filter((vehicle) => ['noir', 'vole'].includes(normalizeStatus(vehicle.statut)));

            if (!stolenVehicles.length) {
                tableBody.replaceChildren(createEmptyStateRow());
                return;
            }

            tableBody.replaceChildren(...stolenVehicles.map(createVehicleRow));
        } catch (error) {
            console.error('Erreur lors du chargement des véhicules signalés :', error);
            tableBody.replaceChildren(createMessageRow('Impossible de charger les véhicules signalés depuis Firestore.', 'error'));
        }
    }

    loadBlacklist();
});
