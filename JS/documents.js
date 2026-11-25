import { db } from './firebase.js';
import { logAction } from './audit-log.js';
import { collection, doc, getDocs, updateDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', function () {
    const tbody = document.getElementById('documents-table-body');
    if (!tbody) return;

    const searchInput = document.querySelector('.search-input');
    const filters = document.querySelectorAll('.filter-select');
    const filterType = filters[0];
    const filterStatus = filters[1];
    const counters = document.querySelectorAll('.users-stats-grid .stat-number');
    let documents = [];

    function parseDate(value, isExpiration) {
        if (!value) return null;
        const date = typeof value.toDate === 'function'
            ? value.toDate()
            : new Date(isExpiration && /^\d{4}-\d{2}-\d{2}$/.test(String(value))
                ? `${value}T23:59:59`
                : value);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatDate(value) {
        const date = parseDate(value, false);
        return date ? date.toLocaleDateString('fr-FR') : '—';
    }

    function normalizeStatus(value) {
        return String(value || '').trim().toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[_-]+/g, ' ')
            .replace(/\s+/g, ' ');
    }

    function getDocumentStatus(item) {
        const validationStatus = normalizeStatus(
            item.statutValidation || item.validationStatut || item.validation_status ||
            item.statut_validation || item.etatValidation || item.status
        );
        const pendingStatuses = [
            'attente',
            'en attente',
            'en attente validation',
            'en attente de validation',
            'a valider',
            'pending',
            'pending validation',
            'pending review',
            'submitted',
            'soumis'
        ];
        if (pendingStatuses.includes(validationStatus)) return 'attente';

        const documentStatus = normalizeStatus(item.statut);
        if (['expire', 'expired'].includes(validationStatus) ||
            ['expire', 'expired'].includes(documentStatus)) {
            return 'expire';
        }

        const expirationDate = parseDate(item.dateExpiration, true);
        if (expirationDate && expirationDate.getTime() < Date.now()) return 'expire';

        if (['valide', 'bientot', 'valid', 'approved', 'approuve', 'accepted'].includes(validationStatus) ||
            ['valide', 'bientot', 'valid', 'approved', 'approuve', 'accepted'].includes(documentStatus)) {
            return 'valide';
        }

        return 'attente';
    }

    function formatType(type) {
        const label = String(type || '').replace(/[-_]+/g, ' ').trim();
        return label ? label.charAt(0).toUpperCase() + label.slice(1) : '—';
    }

    function populateTypeFilter() {
        if (!filterType) return;

        const selectedType = filterType.value;
        filterType.replaceChildren(new Option('Tous les types', ''));

        [...new Set(documents.map((item) => String(item.type || '').trim()).filter(Boolean))]
            .sort((left, right) => left.localeCompare(right, 'fr'))
            .forEach((type) => {
                const option = document.createElement('option');
                option.value = type;
                option.textContent = formatType(type);
                filterType.appendChild(option);
            });

        if (documents.some((item) => String(item.type || '').trim() === selectedType)) {
            filterType.value = selectedType;
        }
    }

    function getStatusBadge(statut) {
        const statuses = {
            valide: ['status-active', 'Validé'],
            attente: ['status-inactive', 'En attente'],
            expire: ['status-inactive', 'Expiré']
        };
        const [className, label] = statuses[statut];
        const badge = document.createElement('span');
        badge.className = `status-badge ${className}`;
        badge.textContent = label;
        return badge;
    }

    function updateCounters() {
        const values = [
            documents.length,
            documents.filter((item) => getDocumentStatus(item) === 'valide').length,
            documents.filter((item) => getDocumentStatus(item) === 'attente').length,
            documents.filter((item) => getDocumentStatus(item) === 'expire').length
        ];
        counters.forEach((counter, index) => {
            counter.textContent = String(values[index] || 0);
        });
    }

    function filterDocuments() {
        const search = (searchInput?.value || '').trim().toLowerCase();
        const type = filterType?.value || '';
        const status = filterStatus?.value || '';

        tbody.querySelectorAll('tr[data-document-id]').forEach((row) => {
            const item = documents.find((documentRecord) => documentRecord.id === row.dataset.documentId);
            if (!item) return;
            const matchesSearch = !search ||
                String(item.matricule || '').toLowerCase().includes(search) ||
                String(item.numero || '').toLowerCase().includes(search) ||
                formatType(item.type).toLowerCase().includes(search);
            const matchesType = !type || item.type === type;
            const matchesStatus = !status || getDocumentStatus(item) === status;
            row.hidden = !(matchesSearch && matchesType && matchesStatus);
        });
    }

    function addActionButton(container, item, action, label, className, svg) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `btn-action ${className}`;
        button.dataset.action = action;
        button.dataset.documentId = item.id;
        button.title = label;
        button.setAttribute('aria-label', label);
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>`;
        container.appendChild(button);
    }

    function createDocumentRow(item) {
        const row = document.createElement('tr');
        row.dataset.documentId = item.id;
        const values = [
            item.matricule || item.plaque || '—',
            formatType(item.type),
            formatDate(item.dateExpiration)
        ];
        values.forEach((value, index) => {
            const cell = document.createElement('td');
            if (index === 0) {
                const strong = document.createElement('strong');
                strong.textContent = value;
                cell.appendChild(strong);
            } else {
                cell.textContent = value;
            }
            row.appendChild(cell);
        });

        const statusCell = document.createElement('td');
        const status = getDocumentStatus(item);
        statusCell.appendChild(getStatusBadge(status));
        row.appendChild(statusCell);

        const actions = document.createElement('td');
        actions.className = 'actions-cell';
        addActionButton(actions, item, 'view', 'Voir', 'btn-view',
            '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>');

        if (status === 'attente') {
            const validateButton = document.createElement('button');
            validateButton.type = 'button';
            validateButton.className = 'btn-secondary';
            validateButton.dataset.action = 'validate';
            validateButton.dataset.documentId = item.id;
            validateButton.textContent = 'Valider';
            actions.appendChild(validateButton);

            const relaunchButton = document.createElement('button');
            relaunchButton.type = 'button';
            relaunchButton.className = 'btn-secondary';
            relaunchButton.dataset.action = 'relaunch';
            relaunchButton.dataset.documentId = item.id;
            relaunchButton.textContent = 'Relancer';
            actions.appendChild(relaunchButton);
        }
        row.appendChild(actions);
        return row;
    }

    function renderDetails(item) {
        window.alert([
            `Véhicule : ${item.matricule || item.plaque || '—'}`,
            `Type : ${formatType(item.type)}`,
            `Organisme : ${getPartnerName(item)}`,
            `Numéro : ${item.numero || '—'}`,
            `Date d’expiration : ${formatDate(item.dateExpiration)}`,
            `Statut : ${getStatusBadgeLabel(getDocumentStatus(item))}`,
            `Pièce jointe : ${item.pieceJointe?.nom || 'Aucun fichier joint'}`
        ].join('\n'));
    }

    function getStatusBadgeLabel(status) {
        return {
            valide: 'Validé',
            attente: 'En attente',
            expire: 'Expiré'
        }[status];
    }

    function getPartnerName(item) {
        const partner = item.partenaire;
        if (typeof partner === 'string') return partner;
        return item.organisme || item.nomPartenaire || item.nom_partenaire ||
            item.assureur || item.centre || partner?.nom_entreprise || partner?.nom || 'partenaire';
    }

    async function renderDocuments() {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 2rem; color: #94a3b8;">Chargement...</td></tr>';
        try {
            const querySnapshot = await getDocs(collection(db, 'documents'));
            documents = querySnapshot.docs.map((documentSnapshot) => ({
                id: documentSnapshot.id,
                ...documentSnapshot.data()
            }));
            updateCounters();
            populateTypeFilter();
            tbody.replaceChildren();

            if (documents.length === 0) {
                const row = tbody.insertRow();
                const cell = row.insertCell();
                cell.colSpan = 5;
                cell.style.cssText = 'text-align: center; padding: 2rem; color: #94a3b8;';
                cell.textContent = 'Aucun document enregistré dans la base de données pour le moment.';
                return;
            }

            documents.forEach((item) => tbody.appendChild(createDocumentRow(item)));
            filterDocuments();
        } catch (error) {
            console.error('Erreur Firebase lors du chargement des documents :', error);
            counters.forEach((counter) => {
                counter.textContent = '—';
            });
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 2rem; color: #fca5a5;">Erreur de chargement.</td></tr>';
        }
    }

    tbody.addEventListener('click', async (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        const item = documents.find((documentRecord) => documentRecord.id === button.dataset.documentId);
        if (!item) return;

        if (button.dataset.action === 'view') {
            if (item.pieceJointe?.url) {
                window.open(item.pieceJointe.url, '_blank', 'noopener,noreferrer');
            } else {
                renderDetails(item);
            }
        } else if (button.dataset.action === 'relaunch') {
            window.alert(`Relance envoyée au partenaire (${getPartnerName(item)}) pour validation`);
        } else if (button.dataset.action === 'validate') {
            button.disabled = true;
            button.textContent = 'Validation...';
            try {
                await updateDoc(doc(db, 'documents', item.id), {
                    statutValidation: 'valide',
                    dateValidation: new Date()
                });
                item.statutValidation = 'valide';
                await logAction(
                    'Validation',
                    'Document',
                    `${item.matricule || item.plaque || 'Plaque inconnue'} — ${formatType(item.type)}`
                );
                updateCounters();
                tbody.replaceChildren(...documents.map(createDocumentRow));
                filterDocuments();
            } catch (error) {
                console.error('Erreur lors de la validation du document :', error);
                window.alert('Impossible de valider ce document. Vérifiez la connexion et les autorisations Firebase.');
                button.disabled = false;
                button.textContent = 'Valider';
            }
        }
    });

    searchInput?.addEventListener('input', filterDocuments);
    filterType?.addEventListener('change', filterDocuments);
    filterStatus?.addEventListener('change', filterDocuments);
    renderDocuments();
});
