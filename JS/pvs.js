import { db } from './firebase.js';
import { logAudit } from './audit-log.js';
import { addDoc, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', function () {
    const tbody = document.getElementById('pvs-table-body');
    if (!tbody) return;

    const searchInput = document.getElementById('pv-search');
    const statusFilter = document.getElementById('pv-status-filter');
    const refreshButton = document.getElementById('refresh-pvs');
    const statElements = {
        total: document.querySelector('[data-pv-stat="total"]'),
        today: document.querySelector('[data-pv-stat="today"]'),
        amount: document.querySelector('[data-pv-stat="amount"]'),
        agents: document.querySelector('[data-pv-stat="agents"]')
    };
    let amendes = [];
    let vehiclesByMatricule = new Map();
    let agentsById = new Map();

    function normalizeMatricule(value) {
        return String(value || '').trim().toUpperCase().replace(/\s+/g, '');
    }

    function getDateValue(amende) {
        return amende.date || amende.dateInfraction || amende.dateCreation || '';
    }

    function getDateKey(value) {
        if (!value) return '';
        if (typeof value === 'string') return value.slice(0, 10);
        if (value.toDate) return value.toDate().toISOString().slice(0, 10);
        return '';
    }

    function formatDate(value) {
        const dateKey = getDateKey(value);
        if (!dateKey) return '—';
        const date = new Date(`${dateKey}T00:00:00`);
        return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('fr-FR');
    }

    function formatAmount(value) {
        const amount = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
        return Number.isFinite(amount)
            ? `${new Intl.NumberFormat('fr-FR').format(amount)} FC`
            : '—';
    }

    function getVehicleName(amende) {
        if (amende.vehicule || amende.marqueModele) return amende.vehicule || amende.marqueModele;
        const vehicle = vehiclesByMatricule.get(normalizeMatricule(amende.plaque || amende.matricule));
        return vehicle ? [vehicle.marque, vehicle.modele].filter(Boolean).join(' ') || '—' : '—';
    }

    function getAmendeNumber(amende) {
        return `AM-${String(amende.id || '').slice(0, 6).toUpperCase() || '—'}`;
    }

    function getAgentName(amende) {
        return agentsById.get(amende.agent_id) || amende.agent || amende.agent_id || '—';
    }

    function createCell(value, strong = false) {
        const cell = document.createElement('td');
        if (strong) {
            const text = document.createElement('strong');
            text.textContent = value;
            cell.appendChild(text);
        } else {
            cell.textContent = value;
        }
        return cell;
    }

    function showDetails(amende) {
        const dialog = document.createElement('dialog');
        dialog.className = 'user-dialog';
        const header = document.createElement('div');
        header.className = 'user-dialog-header';
        const title = document.createElement('h2');
        title.textContent = `Amende ${getAmendeNumber(amende)}`;
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'user-dialog-close';
        close.setAttribute('aria-label', 'Fermer');
        close.textContent = '×';
        close.addEventListener('click', () => dialog.close());
        header.append(title, close);

        const details = document.createElement('dl');
        details.className = 'user-details';
        const fields = [
            ['Date de l’amende', formatDate(getDateValue(amende))],
            ['Plaque', amende.plaque || amende.matricule || '—'],
            ['Véhicule', getVehicleName(amende)],
            ['Motif', amende.motif || '—'],
            ['Montant', formatAmount(amende.montant)],
            ['Agent', getAgentName(amende)],
            ['Statut', amende.statut || 'impayée']
        ];
        fields.forEach(([label, value]) => {
            const item = document.createElement('div');
            const term = document.createElement('dt');
            term.textContent = label;
            const description = document.createElement('dd');
            description.textContent = String(value);
            item.append(term, description);
            details.appendChild(item);
        });
        dialog.append(header, details);
        dialog.addEventListener('click', (event) => {
            if (event.target === dialog) dialog.close();
        });
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        document.body.appendChild(dialog);
        dialog.showModal();
    }

    function updateStats() {
        const today = new Date();
        const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        const todayPvs = amendes.filter((amende) => getDateKey(getDateValue(amende)) === todayKey);
        const totalAmount = amendes.reduce((sum, amende) => {
            const amount = Number(String(amende.montant ?? '').replace(/[^\d.-]/g, ''));
            return sum + (Number.isFinite(amount) ? amount : 0);
        }, 0);
        const agents = new Set(amendes.map((amende) => String(getAgentName(amende) || '').trim()).filter(Boolean));

        if (statElements.total) statElements.total.textContent = String(amendes.length);
        if (statElements.today) statElements.today.textContent = String(todayPvs.length);
        if (statElements.amount) statElements.amount.textContent = formatAmount(totalAmount);
        if (statElements.agents) statElements.agents.textContent = String(agents.size);
    }

    function renderRows() {
        const query = (searchInput?.value || '').trim().toLowerCase();
        const status = statusFilter?.value || '';
        const filteredAmendes = amendes.filter((amende) => {
            const searchable = [
                amende.plaque,
                getAmendeNumber(amende),
                getVehicleName(amende),
                amende.motif,
                getAgentName(amende)
            ].join(' ').toLowerCase();
            return (!query || searchable.includes(query)) &&
                (!status || String(amende.statut || 'impayée').trim().toLowerCase() === status);
        });

        tbody.replaceChildren();
        if (!filteredAmendes.length) {
            const row = tbody.insertRow();
            const cell = row.insertCell();
            cell.colSpan = 8;
            cell.className = 'table-empty';
            cell.textContent = amendes.length ? 'Aucune amende ne correspond à la recherche.' : 'Aucune amende enregistrée.';
            return;
        }

        filteredAmendes.forEach((amende) => {
            const row = document.createElement('tr');
            row.append(
                createCell(formatDate(getDateValue(amende))),
                createCell(getAmendeNumber(amende)),
                createCell(amende.plaque || amende.matricule || '—', true),
                createCell(getVehicleName(amende)),
                createCell(amende.motif || '—'),
                createCell(formatAmount(amende.montant)),
                createCell(amende.statut || 'impayée')
            );

            const actionsCell = document.createElement('td');
            actionsCell.className = 'actions-cell';
            const detailsButton = document.createElement('button');
            detailsButton.type = 'button';
            detailsButton.className = 'btn-secondary';
            detailsButton.textContent = 'Voir';
            detailsButton.addEventListener('click', () => showDetails(amende));
            actionsCell.appendChild(detailsButton);
            if (String(amende.statut || 'impayée').trim().toLowerCase() === 'impayée' ||
                String(amende.statut || '').trim().toLowerCase() === 'impayee') {
                const reminderButton = document.createElement('button');
                reminderButton.type = 'button';
                reminderButton.className = 'btn-secondary';
                reminderButton.textContent = 'Relancer';
                reminderButton.setAttribute('aria-label', `Relancer l’amende ${getAmendeNumber(amende)}`);
                reminderButton.addEventListener('click', async () => {
                    reminderButton.disabled = true;
                    try {
                        const admin = JSON.parse(localStorage.getItem('kapitrans-user') || 'null');
                        if (admin?.role !== 'ADMIN') {
                            window.alert('Cette action est réservée aux administrateurs.');
                            reminderButton.disabled = false;
                            return;
                        }
                        await addDoc(collection(db, 'alerts'), {
                            amende_id: amende.id,
                            plaque: amende.plaque || amende.matricule || '',
                            type: 'relance-amende',
                            gravite: 'info',
                            message: `Relance de l’amende impayée ${getAmendeNumber(amende)} — ${amende.plaque || amende.matricule || 'plaque inconnue'}`,
                            date: new Date().toISOString(),
                            statut: 'nouvelle',
                            admin_id: admin?.uid || ''
                        });
                        await logAudit({
                            actionType: 'create',
                            action: 'Relance',
                            entite: 'Amende',
                            details: `${getAmendeNumber(amende)} — ${amende.plaque || amende.matricule || '—'}`
                        });
                        window.alert('Relance enregistrée.');
                    } catch (error) {
                        console.error('Impossible d’enregistrer la relance de l’amende.', error);
                        window.alert('La relance a échoué. Vérifiez vos droits et réessayez.');
                        reminderButton.disabled = false;
                    }
                });
                actionsCell.appendChild(reminderButton);
            }
            row.appendChild(actionsCell);
            tbody.appendChild(row);
        });
    }

    async function renderAmendes() {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 2rem; color: #94a3b8;">Chargement...</td></tr>';
        try {
            const [amendeSnapshot, vehicleSnapshot, agentSnapshot] = await Promise.all([
                getDocs(collection(db, 'amendes')),
                getDocs(collection(db, 'vehicules_dgi')).catch((error) => {
                    console.warn('Impossible de charger le registre DGI pour afficher les véhicules.', error);
                    return null;
                }),
                getDocs(collection(db, 'users')).catch((error) => {
                    console.warn('Impossible de charger les profils agents des amendes.', error);
                    return null;
                })
            ]);
            amendes = amendeSnapshot.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
            vehiclesByMatricule = new Map((vehicleSnapshot?.docs || []).map((snapshot) => {
                const vehicle = snapshot.data();
                return [normalizeMatricule(vehicle.plaque || vehicle.matricule), vehicle];
            }));
            agentsById = new Map((agentSnapshot?.docs || []).map((snapshot) => {
                const agent = snapshot.data();
                return [snapshot.id, agent.nom || agent.email || snapshot.id];
            }));
            updateStats();
            renderRows();
        } catch (error) {
            console.error('Erreur lors du chargement des amendes.', error);
            tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 2rem; color: #fca5a5;">Erreur de chargement des amendes.</td></tr>';
        }
    }

    searchInput?.addEventListener('input', renderRows);
    statusFilter?.addEventListener('change', renderRows);
    refreshButton?.addEventListener('click', renderAmendes);
    renderAmendes();
});