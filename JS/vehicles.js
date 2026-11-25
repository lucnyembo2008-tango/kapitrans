import { db } from './firebase.js';
import { logAudit } from './audit-log.js';
import { addDoc, collection, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

document.addEventListener('DOMContentLoaded', function () {
    const tbody = document.querySelector('.data-table tbody');
    if (!tbody) return;

    const searchInput = document.querySelector('.search-input');
    const importButton = document.querySelector('#dgi-import-button');
    const importStatus = document.querySelector('#dgi-import-status');
    const filters = document.querySelectorAll('.filter-select');
    const filterStatus = filters[0];
    const filterCategory = filters[1];
    const counters = document.querySelectorAll('.vehicles-stats-grid .stat-number');
    const vehiclesCollection = collection(db, 'vehicules_dgi');
    let vehicles = [];

    function normalizeVehicleStatus(status) {
        const value = String(status || '').trim().toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
        if (['conforme', 'vert', 'green', 'valide'].includes(value)) return 'conforme';
        if (['surveiller', 'a surveiller', 'orange', 'watch'].includes(value)) return 'surveiller';
        if (['non-conforme', 'non conforme', 'nonconforme', 'rouge', 'red'].includes(value)) return 'non-conforme';
        return '';
    }

    function normalizeCategory(category) {
        const value = String(category || '').trim().toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
        if (value.includes('transport')) return 'transport';
        if (value.includes('prive')) return 'prive';
        if (value.includes('camion')) return 'camion';
        if (value.includes('moto')) return 'moto';
        return value;
    }

    function updateCounters() {
        const values = [
            vehicles.length,
            vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'conforme').length,
            vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'surveiller').length,
            vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'non-conforme').length
        ];
        counters.forEach((counter, index) => {
            counter.textContent = String(values[index] || 0);
        });
    }

    function filterVehicles() {
        const search = (searchInput?.value || '').trim().toLowerCase();
        const status = filterStatus?.value || '';
        const category = filterCategory?.value || '';

        tbody.querySelectorAll('tr[data-vehicle-id]').forEach((row) => {
            const vehicle = vehicles.find((entry) => entry.id === row.dataset.vehicleId);
            if (!vehicle) return;
            const searchableText = [vehicle.plaque, vehicle.marque].join(' ').toLowerCase();
            const matchesSearch = !search || searchableText.includes(search);
            const matchesStatus = !status || normalizeVehicleStatus(vehicle.statut) === status;
            const matchesCategory = !category || normalizeCategory(vehicle.type_vehicule) === category;
            row.hidden = !(matchesSearch && matchesStatus && matchesCategory);
        });
    }

    function createVehicleRow(vehicle) {
        const row = document.createElement('tr');
        row.dataset.vehicleId = vehicle.id;

        const matriculeCell = row.insertCell();
        const matricule = document.createElement('strong');
        matricule.className = 'matricule';
        matricule.textContent = vehicle.plaque || '—';
        matriculeCell.appendChild(matricule);

        row.insertCell().textContent = vehicle.marque || '—';
        row.insertCell().textContent = vehicle.type_vehicule || '—';

        const statusCell = row.insertCell();
        const status = String(vehicle.statut || '—');
        const statusKind = normalizeVehicleStatus(status);
        const statusBadge = document.createElement('span');
        statusBadge.className = `status-badge${statusKind ? ` status-${statusKind}` : ''}`;
        statusBadge.textContent = status;
        statusCell.appendChild(statusBadge);

        return row;
    }

    function renderVehicleRows() {
        tbody.replaceChildren();
        if (vehicles.length === 0) {
            const row = tbody.insertRow();
            const cell = row.insertCell();
            cell.colSpan = 4;
            cell.style.cssText = 'text-align: center; padding: 2rem; color: #94a3b8;';
            cell.textContent = 'Aucun véhicule enregistré.';
            updateCounters();
            return;
        }

        vehicles.forEach((vehicle) => tbody.appendChild(createVehicleRow(vehicle)));
        updateCounters();
        filterVehicles();
    }

    const unsubscribe = onSnapshot(vehiclesCollection, (snapshot) => {
        vehicles = snapshot.docs.map((vehicleDoc) => ({
            ...vehicleDoc.data(),
            id: vehicleDoc.id
        }));
        renderVehicleRows();
    }, (error) => {
        console.error('Erreur Firebase lors du chargement des véhicules :', error);
        vehicles = [];
        updateCounters();
        tbody.replaceChildren();
        const row = tbody.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 4;
        cell.style.cssText = 'text-align: center; padding: 2rem; color: #fca5a5;';
        cell.textContent = 'Erreur de chargement des véhicules depuis Firestore.';
    });
    window.addEventListener('pagehide', unsubscribe, { once: true });

    importButton?.addEventListener('click', async () => {
        importButton.disabled = true;
        if (importStatus) {
            importStatus.hidden = false;
            importStatus.textContent = 'Ajout du véhicule de test...';
        }

        try {
            const vehicleData = {
                plaque: 'KIN 9999 ZZ',
                marque: 'Honda',
                statut: 'Vert',
                type_vehicule: 'Privé'
            };
            const vehicleReference = await addDoc(vehiclesCollection, vehicleData);
            if (importStatus) importStatus.textContent = 'Véhicule ajouté à la collection vehicules_dgi.';

            const auditSaved = await logAudit({
                actionType: 'create',
                action: 'Importation',
                entite: 'Véhicule',
                details: `${vehicleData.plaque} — ${vehicleData.marque} — document ${vehicleReference.id}`
            });
            if (!auditSaved && importStatus) {
                importStatus.textContent = 'Véhicule ajouté, mais le journal d’audit n’a pas pu être mis à jour.';
            }
        } catch (error) {
            console.error('Impossible d’ajouter le véhicule dans vehicules_dgi.', error);
            if (importStatus) importStatus.textContent = 'Échec de l’ajout du véhicule. Vérifiez la connexion et les droits Firestore.';
        } finally {
            importButton.disabled = false;
        }
    });

    searchInput?.addEventListener('input', filterVehicles);
    filterStatus?.addEventListener('change', filterVehicles);
    filterCategory?.addEventListener('change', filterVehicles);
});
