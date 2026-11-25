import { db } from './firebase.js';
import { addDoc, collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

document.addEventListener('DOMContentLoaded', function () {
    const tableBody = document.getElementById('iot-equipment-list');
    const deployButton = document.getElementById('iot-deploy-button');
    const feedback = document.getElementById('iot-feedback');
    const simulateButton = document.getElementById('iot-simulate-button');
    const cameraFeed = document.getElementById('iot-camera-feed');
    const scanLabel = document.getElementById('iot-scan-label');
    const scanResult = document.getElementById('iot-scan-result');
    const analysisState = document.getElementById('iot-analysis-state');
    const analysisMessage = document.getElementById('iot-analysis-message');
    const patrolButton = document.getElementById('iot-patrol-button');
    const currentTime = document.getElementById('iot-current-time');
    const infoPlate = document.getElementById('iot-info-plate');
    const infoModel = document.getElementById('iot-info-model');
    const infoOwner = document.getElementById('iot-info-owner');
    const infoStatus = document.getElementById('iot-info-status');
    if (!tableBody || !deployButton) return;

    function updateClock() {
        if (!currentTime) return;
        const now = new Date();
        currentTime.textContent = now.toLocaleTimeString('fr-FR', { hour12: false });
        currentTime.dateTime = now.toISOString();
    }

    updateClock();
    window.setInterval(updateClock, 1000);

    function showFeedback(message, type) {
        if (!feedback) return;
        feedback.textContent = message;
        feedback.className = `iot-feedback iot-feedback--${type}`;
        feedback.hidden = false;
    }

    function createMessageRow(message, isError) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 3;
        cell.className = isError ? 'iot-table-message iot-table-message--error' : 'iot-table-message';
        cell.textContent = message;
        row.appendChild(cell);
        return row;
    }

    function createEquipmentRow(equipment) {
        const row = document.createElement('tr');
        const name = document.createElement('td');
        name.textContent = equipment.nom || '—';

        const location = document.createElement('td');
        location.textContent = equipment.emplacement || '—';

        const statusCell = document.createElement('td');
        const status = document.createElement('span');
        const label = String(equipment.statut || 'Inconnu');
        const normalizedStatus = label.trim().toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
        const statusClass = normalizedStatus === 'en ligne'
            ? 'iot-status--online'
            : normalizedStatus === 'hors ligne'
                ? 'iot-status--offline'
                : normalizedStatus === 'maintenance'
                    ? 'iot-status--maintenance'
                    : 'iot-status--unknown';
        status.className = `iot-status ${statusClass}`;
        status.textContent = label;
        statusCell.appendChild(status);

        row.append(name, location, statusCell);
        return row;
    }

    async function loadEquipment() {
        tableBody.replaceChildren(createMessageRow('Chargement des équipements...'));
        try {
            const snapshot = await getDocs(collection(db, 'equipements_iot'));
            tableBody.replaceChildren();

            if (snapshot.empty) {
                tableBody.appendChild(createMessageRow('Aucun équipement enregistré.'));
                return true;
            }

            snapshot.forEach((equipmentDocument) => {
                tableBody.appendChild(createEquipmentRow(equipmentDocument.data()));
            });
            return true;
        } catch (error) {
            console.error('Erreur lors du chargement des équipements IoT :', error);
            tableBody.replaceChildren(createMessageRow('Impossible de charger les équipements.', true));
            showFeedback('La lecture des équipements a échoué. Vérifiez la connexion et les autorisations Firebase.', 'error');
            return false;
        }
    }

    deployButton.addEventListener('click', async function () {
        deployButton.disabled = true;
        if (feedback) {
            feedback.hidden = true;
            feedback.textContent = '';
        }

        try {
            await addDoc(collection(db, 'equipements_iot'), {
                nom: 'Caméra ANPR',
                emplacement: 'Boulevard du 30 Juin',
                statut: 'En ligne'
            });

            const refreshed = await loadEquipment();
            if (refreshed) showFeedback('Équipement de simulation déployé.', 'success');
        } catch (error) {
            console.error('Erreur lors du déploiement de l’équipement IoT :', error);
            showFeedback('Le déploiement a échoué. Vérifiez la connexion et les autorisations Firebase.', 'error');
        } finally {
            deployButton.disabled = false;
        }
    });

    if (simulateButton && cameraFeed && scanLabel && scanResult && analysisState && analysisMessage &&
        infoPlate && infoModel && infoOwner && infoStatus) {
        simulateButton.addEventListener('click', async function () {
            simulateButton.disabled = true;
            cameraFeed.classList.remove('has-result', 'is-scanning');
            cameraFeed.classList.add('is-scanning');
            scanLabel.hidden = false;
            analysisState.classList.add('is-analyzing');
            analysisMessage.textContent = 'Analyse en cours...';
            scanResult.hidden = true;

            await new Promise((resolve) => window.setTimeout(resolve, 1500));

            scanLabel.hidden = true;
            cameraFeed.classList.remove('is-scanning');
            cameraFeed.classList.add('has-result');
            infoPlate.textContent = 'KIN 1234 AB';
            infoModel.textContent = 'Toyota Corolla';
            infoOwner.textContent = 'M. Patrick Ilunga';
            infoStatus.textContent = 'CONFORME';
            analysisState.classList.remove('is-analyzing');
            analysisMessage.textContent = 'Analyse terminée — véhicule identifié';
            scanResult.hidden = false;
            simulateButton.disabled = false;
        });
    }

    if (patrolButton) {
        patrolButton.addEventListener('click', function () {
            window.alert('🚨 Une patrouille a été signalée sur le Boulevard du 30 Juin.');
        });
    }

    loadEquipment();
});
