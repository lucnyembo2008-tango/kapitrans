import { db } from './firebase.js';
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

document.addEventListener('DOMContentLoaded', async function () {
    const tableBody = document.getElementById('partners-table-body');
    if (!tableBody) return;

    function formatValue(value) {
        return value === undefined || value === null || value === '' ? '—' : String(value);
    }

    function formatCreationDate(value) {
        if (!value) return '—';

        const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value);
        return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('fr-FR');
    }

    function createCell(value) {
        const cell = document.createElement('td');
        cell.textContent = value;
        return cell;
    }

    function showTableMessage(message) {
        const row = document.createElement('tr');
        const cell = createCell(message);
        cell.colSpan = 5;
        row.appendChild(cell);
        tableBody.replaceChildren(row);
    }

    try {
        const partnersSnapshot = await getDocs(collection(db, 'partenaires'));
        if (partnersSnapshot.empty) {
            showTableMessage('Aucun partenaire enregistré.');
            return;
        }

        partnersSnapshot.forEach(function (partnerDocument) {
            const partner = partnerDocument.data();
            const name = formatValue(partner.nom_entreprise);
            const type = formatValue(partner.type);
            const email = formatValue(partner.email);
            const creationDate = formatCreationDate(
                partner.dateCreation || partner.date_creation || partner.createdAt || partner.created_at
            );
            const row = document.createElement('tr');

            row.append(
                createCell(name),
                createCell(type),
                createCell(email),
                createCell(creationDate)
            );

            const actionCell = document.createElement('td');
            const detailsButton = document.createElement('button');
            detailsButton.className = 'btn-secondary';
            detailsButton.type = 'button';
            detailsButton.textContent = 'Voir détails';
            detailsButton.addEventListener('click', function () {
                window.alert([
                    `Organisation : ${name}`,
                    `Type : ${type}`,
                    `Email : ${email}`,
                    `Date de création : ${creationDate}`
                ].join('\n'));
            });
            actionCell.appendChild(detailsButton);
            row.appendChild(actionCell);
            tableBody.appendChild(row);
        });
    } catch (error) {
        console.error('Erreur lors du chargement des partenaires Firestore :', error);
        showTableMessage('Impossible de charger les partenaires. Réessayez plus tard.');
    }
});
