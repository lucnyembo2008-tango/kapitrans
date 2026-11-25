import { db } from './firebase.js';
import { collection, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

document.addEventListener('DOMContentLoaded', function () {
    const tbody = document.getElementById('audit-table-body');
    if (!tbody) return;

    const searchInput = document.getElementById('audit-search');
    const userFilter = document.getElementById('audit-user-filter');
    const actionFilter = document.getElementById('audit-action-filter');
    const entityFilter = document.getElementById('audit-entity-filter');
    const statElements = {
        total: document.querySelector('[data-audit-stat="total"]'),
        today: document.querySelector('[data-audit-stat="today"]'),
        modifications: document.querySelector('[data-audit-stat="modifications"]'),
        deletions: document.querySelector('[data-audit-stat="deletions"]')
    };
    let auditEntries = [];

    function normalize(value) {
        return String(value || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function getDate(entry) {
        const value = entry.timestamp || entry.date;
        if (!value) return null;
        if (typeof value.toDate === 'function') {
            const date = value.toDate();
            return Number.isNaN(date.getTime()) ? null : date;
        }
        if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

        const rawValue = String(value).trim();
        const parsed = new Date(rawValue);
        if (!Number.isNaN(parsed.getTime())) return parsed;

        const localized = rawValue.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
        if (!localized) return null;
        return new Date(
            Number(localized[3]),
            Number(localized[2]) - 1,
            Number(localized[1]),
            Number(localized[4] || 0),
            Number(localized[5] || 0),
            Number(localized[6] || 0)
        );
    }

    function getActionLabel(entry) {
        return String(entry.action || entry.actionType || '—').trim();
    }

    function getActionCategory(entry) {
        const value = normalize(`${entry.action || ''} ${entry.actionType || ''}`);
        if (value.includes('signalement') || value.includes('report')) return 'report';
        if (value.includes('suppression') || value.includes('delete') || value.includes('remove')) return 'delete';
        if (value.includes('validation') || value.includes('approve')) return 'validation';
        if (value.includes('modification') || value.includes('update') || value.includes('edit')) return 'modification';
        if (value.includes('recherche') || value.includes('search') || value.includes('read') || value.includes('view')) return 'search';
        if (value.includes('creation') || value.includes('create') || value.includes('ajout')) return 'create';
        if (value.includes('login') || value.includes('connexion')) return 'login';
        if (value.includes('logout') || value.includes('deconnexion')) return 'logout';
        return 'other';
    }

    function formatDate(entry) {
        const date = getDate(entry);
        return date
            ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
            : '—';
    }

    function updateStats() {
        const now = new Date();
        const todayCount = auditEntries.filter((entry) => {
            const date = getDate(entry);
            return date && date.getFullYear() === now.getFullYear() &&
                date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
        }).length;
        const modificationCount = auditEntries.filter((entry) => {
            const category = getActionCategory(entry);
            return category === 'validation' || category === 'modification';
        }).length;
        const deletionCount = auditEntries.filter((entry) => getActionCategory(entry) === 'delete').length;

        if (statElements.total) statElements.total.textContent = String(auditEntries.length);
        if (statElements.today) statElements.today.textContent = String(todayCount);
        if (statElements.modifications) statElements.modifications.textContent = String(modificationCount);
        if (statElements.deletions) statElements.deletions.textContent = String(deletionCount);
    }

    function updateFilterOptions(select, placeholder, values) {
        if (!select) return;
        const selected = select.value;
        select.replaceChildren(new Option(placeholder, ''));
        values.forEach((value) => select.add(new Option(value, value)));
        if (values.includes(selected)) select.value = selected;
    }

    function populateFilters() {
        updateFilterOptions(
            userFilter,
            'Tous les utilisateurs',
            [...new Set(auditEntries.map((entry) => String(entry.utilisateur || '').trim()).filter(Boolean))]
                .sort((left, right) => left.localeCompare(right, 'fr'))
        );
        updateFilterOptions(
            actionFilter,
            'Toutes les actions',
            [...new Set(auditEntries.map(getActionLabel).filter((value) => value !== '—'))]
                .sort((left, right) => left.localeCompare(right, 'fr'))
        );
        updateFilterOptions(
            entityFilter,
            'Toutes les entités',
            [...new Set(auditEntries.map((entry) => String(entry.entite || '').trim()).filter(Boolean))]
                .sort((left, right) => left.localeCompare(right, 'fr'))
        );
    }

    function createCell(value, className) {
        const cell = document.createElement('td');
        if (className) cell.className = className;
        cell.textContent = value || '—';
        return cell;
    }

    function createEntryRow(entry) {
        const row = document.createElement('tr');
        const actionCell = document.createElement('td');
        const actionBadge = document.createElement('span');
        const category = getActionCategory(entry);
        actionBadge.className = `audit-action action-${category}`;
        actionBadge.textContent = getActionLabel(entry);
        actionCell.appendChild(actionBadge);

        const entityCell = document.createElement('td');
        const entityBadge = document.createElement('span');
        entityBadge.className = 'audit-entity';
        entityBadge.textContent = String(entry.entite || '—');
        entityCell.appendChild(entityBadge);

        row.append(
            createCell(formatDate(entry), 'audit-date'),
            createCell(String(entry.utilisateur || '—')),
            actionCell,
            entityCell,
            createCell(String(entry.details || '—'))
        );
        return row;
    }

    function createMessageRow(message, type) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 5;
        cell.className = `audit-table-message audit-table-message--${type}`;
        cell.textContent = message;
        row.appendChild(cell);
        return row;
    }

    function renderEntries() {
        tbody.setAttribute('aria-busy', 'false');
        updateStats();
        populateFilters();

        const query = normalize(searchInput?.value);
        const selectedUser = userFilter?.value || '';
        const selectedAction = actionFilter?.value || '';
        const selectedEntity = entityFilter?.value || '';
        const filteredEntries = auditEntries
            .filter((entry) => {
                const searchable = normalize([
                    entry.utilisateur,
                    getActionLabel(entry),
                    entry.entite,
                    entry.details
                ].join(' '));
                return (!query || searchable.includes(query)) &&
                    (!selectedUser || entry.utilisateur === selectedUser) &&
                    (!selectedAction || getActionLabel(entry) === selectedAction) &&
                    (!selectedEntity || entry.entite === selectedEntity);
            })
            .sort((left, right) => (getDate(right)?.getTime() || 0) - (getDate(left)?.getTime() || 0));

        if (!filteredEntries.length) {
            const message = auditEntries.length
                ? 'Aucune action ne correspond aux filtres.'
                : 'Aucune action enregistrée dans le système pour le moment.';
            tbody.replaceChildren(createMessageRow(message, 'empty'));
            return;
        }
        tbody.replaceChildren(...filteredEntries.map(createEntryRow));
    }

    function readEntries(snapshot) {
        tbody.replaceChildren();
        auditEntries = snapshot.docs.map((auditDocument) => ({
            ...auditDocument.data(),
            id: auditDocument.id
        }));
        renderEntries();
    }

    function showLoadError() {
        tbody.setAttribute('aria-busy', 'false');
        tbody.replaceChildren(createMessageRow('Impossible de charger le journal depuis Firestore.', 'error'));
    }

    [searchInput, userFilter, actionFilter, entityFilter].forEach((control) => {
        control?.addEventListener(control === searchInput ? 'input' : 'change', renderEntries);
    });

    tbody.replaceChildren(createMessageRow('Chargement du journal...', 'loading'));
    try {
        onSnapshot(collection(db, 'audit'), readEntries, (error) => {
            console.error('Erreur lors de la mise à jour en temps réel du journal :', error);
            if (!auditEntries.length) showLoadError();
        });
    } catch (error) {
        console.error('Erreur lors du chargement du journal Firestore :', error);
        showLoadError();
    }
});
