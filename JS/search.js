import { auth, db } from './firebase.js';
import { logAction } from './audit-log.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { addDoc, collection, getDocs, onSnapshot, query, where } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

document.addEventListener('DOMContentLoaded', async function () {
    const form = document.getElementById('vehicle-search-form');
    const input = document.getElementById('vehicle-registration');
    const resultConforme = document.getElementById('result-conforme');
    const resultNonConforme = document.getElementById('result-non-conforme');
    const recentList = document.querySelector('.recent-list');
    const dailyStats = {
        verified: document.querySelector('[data-agent-stat="verified"]'),
        conforming: document.querySelector('[data-agent-stat="conforming"]'),
        reported: document.querySelector('[data-agent-stat="reported"]')
    };

    function normalizeAuditText(value) {
        return String(value || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function getAuditDate(value) {
        if (value && typeof value.toDate === 'function') return value.toDate();
        if (value instanceof Date) return value;
        if (typeof value === 'string' || typeof value === 'number') {
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? null : date;
        }
        return null;
    }

    function updateDailyStats(documents) {
        const now = new Date();
        const todayEntries = documents
            .map((auditDocument) => auditDocument.data())
            .filter((entry) => {
                const date = getAuditDate(entry.date || entry.timestamp);
                return date && date.getFullYear() === now.getFullYear() &&
                    date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
            });
        const searches = todayEntries.filter((entry) =>
            /\b(recherche|search)\b/.test(normalizeAuditText(`${entry.action || ''} ${entry.actionType || ''}`))
        );
        const conformingSearches = searches.filter((entry) =>
            /\bstatut\s+(vert|conforme)\b/.test(normalizeAuditText(entry.details))
        ).length;
        const flaggedSearches = searches.filter((entry) =>
            /\bstatut\s+(rouge|noir|non-conforme|non conforme)\b/.test(normalizeAuditText(entry.details))
        ).length;
        const reportActions = todayEntries.filter((entry) => {
            const action = normalizeAuditText(`${entry.action || ''} ${entry.actionType || ''} ${entry.entite || ''}`);
            return !/\b(recherche|search)\b/.test(action) &&
                /\b(signalement|report|amende|verbalisation|verbaliser)\b/.test(action);
        }).length;
        const reported = flaggedSearches + reportActions;

        if (dailyStats.verified) dailyStats.verified.textContent = String(searches.length);
        if (dailyStats.conforming) dailyStats.conforming.textContent = String(conformingSearches);
        if (dailyStats.reported) dailyStats.reported.textContent = String(reported);
    }

    let unsubscribeAgentAudit = null;
    onAuthStateChanged(auth, function (user) {
        if (unsubscribeAgentAudit) unsubscribeAgentAudit();
        unsubscribeAgentAudit = null;
        updateDailyStats([]);
        if (!user) return;

        const agentAuditQuery = query(collection(db, 'audit'), where('uid', '==', user.uid));
        unsubscribeAgentAudit = onSnapshot(
            agentAuditQuery,
            (snapshot) => updateDailyStats(snapshot.docs),
            (error) => console.error('Impossible de charger les statistiques journalières de l’agent.', error)
        );
    }, function (error) {
        console.error('Impossible de vérifier la session de l’agent pour ses statistiques.', error);
    });

    function normalizeMatricule(value) {
        return String(value || '').trim().toUpperCase().replace(/\s+/g, '');
    }

    function getVehicleStatusPresentation(value) {
        const rawStatus = String(value || '').trim();
        const status = normalizeAuditText(rawStatus);
        if (status === 'vert' || status === 'conforme') {
            return { kind: 'green', label: 'Conforme' };
        }
        if (status === 'rouge' || status === 'non-conforme' || status === 'non conforme') {
            return { kind: 'red', label: 'Non conforme' };
        }
        if (status === 'noir' || status === 'vole') {
            return { kind: 'black', label: 'Véhicule volé' };
        }
        return { kind: 'unknown', label: rawStatus || 'Statut inconnu' };
    }

    function getCurrentAgentName() {
        try {
            const user = JSON.parse(localStorage.getItem('kapitrans-user') || 'null');
            if (user?.nom) return user.nom;
            if (user?.email) return user.email.split('@')[0];
        } catch (error) {
            console.warn('Impossible de lire le profil de l’agent.', error);
        }
        return 'Agent';
    }

    function readRecentSearches() {
        try {
            return JSON.parse(localStorage.getItem('kapitrans-recent-searches') || '[]');
        } catch (error) {
            return [];
        }
    }

    function saveRecentSearches(entries) {
        localStorage.setItem('kapitrans-recent-searches', JSON.stringify(entries));
    }

    function renderRecentSearches() {
        if (!recentList) return;

        const searches = readRecentSearches();
        if (!searches.length) {
            recentList.innerHTML = '<div class="recent-empty">Aucune recherche récente.</div>';
            return;
        }

        recentList.innerHTML = '';
        searches.slice(0, 5).forEach((entry) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'recent-item';
            const isFlagged = ['red', 'black'].includes(getVehicleStatusPresentation(entry.status).kind);
            button.innerHTML = `
                <div class="recent-item-left">
                    <span class="recent-matricule">${entry.matricule || '—'}</span>
                    <span class="recent-time">${entry.label || 'Recherche récente'}</span>
                </div>
                <span class="recent-status ${isFlagged ? 'recent-status-danger' : 'recent-status-safe'}">${isFlagged ? 'Critique' : 'OK'}</span>
            `;
            button.addEventListener('click', () => {
                input.value = entry.matricule || '';
                form.requestSubmit();
            });
            recentList.appendChild(button);
        });
    }

    if (!form || !input) return;

    function showSection(section) {
        if (resultConforme) resultConforme.style.display = section === resultConforme ? 'block' : 'none';
        if (resultNonConforme) resultNonConforme.style.display = section === resultNonConforme ? 'block' : 'none';
    }

    function normalizeDocumentType(type) {
        return normalizeAuditText(type).replace(/[\s_]+/g, '-');
    }

    function getRequiredDocuments(vehicle) {
        const vehicleType = normalizeDocumentType(vehicle?.type_vehicule);
        const requiredDocuments = [
            {
                type: 'assurance',
                label: "Assurance",
                aliases: ['attestation-assurance', 'assurance'],
                vehicleStatusField: 'assurance_statut',
                vehicleExpirationField: 'assurance_date_expiration'
            },
            {
                type: 'visite-technique',
                label: 'Visite Technique',
                aliases: ['certificat-controle-technique', 'certificat-de-controle-technique', 'visite-technique', 'controle-technique'],
                vehicleStatusField: 'visite_statut',
                vehicleExpirationField: 'visite_date_expiration'
            },
            {
                type: 'vignette',
                label: 'Vignette',
                aliases: ['vignette'],
                vehicleStatusField: 'vignette_statut',
                vehicleExpirationField: 'vignette_date_expiration'
            },
            {
                type: 'carte-rose',
                label: 'Carte Rose',
                aliases: ['carte-rose', 'carte-rose-vehicule', 'certificat-immatriculation']
            }
        ];

        if (/\b(taxi|bus)\b/.test(vehicleType) || vehicleType.includes('transport')) {
            requiredDocuments.push(
                {
                    type: 'carte-transport',
                    label: 'Carte de transport en commun',
                    aliases: ['carte-de-transport-en-commun', 'carte-transport-en-commun', 'carte-transport-commun', 'autorisation-transport']
                },
                {
                    type: 'macaron-station',
                    label: 'Macaron de station',
                    aliases: ['macaron-de-station', 'macaron-station']
                }
            );
        }

        if (vehicleType.includes('camion')) {
            requiredDocuments.push({
                type: 'patente',
                label: 'Patente',
                aliases: ['patente']
            });
        }

        return requiredDocuments;
    }

    function getExpirationDate(value) {
        if (!value) return null;
        if (value && typeof value.toDate === 'function') return value.toDate();
        if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
        if (typeof value === 'number') {
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? null : date;
        }

        const rawValue = String(value).trim();
        if (!rawValue) return null;
        const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(rawValue)
            ? `${rawValue}T23:59:59`
            : rawValue;
        const date = new Date(dateValue);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function getDocumentDisplayStatus(documentItem) {
        if (!documentItem) return { key: 'missing', label: 'Manquant' };

        if (documentItem.dateExpiration) {
            const expirationDate = getExpirationDate(documentItem.dateExpiration);
            if (!expirationDate) return { key: 'unknown', label: 'Date invalide' };
            return expirationDate.getTime() >= Date.now()
                ? { key: 'valid', label: 'Valide' }
                : { key: 'expired', label: 'Expiré' };
        }

        const storedStatus = normalizeAuditText(documentItem.statut);
        if (['valide', 'valid'].includes(storedStatus)) return { key: 'valid', label: 'Valide' };
        if (['expire', 'expired', 'non-conforme', 'non conforme'].includes(storedStatus)) {
            return { key: 'expired', label: 'Expiré' };
        }
        if (['bientot', 'expiring'].includes(storedStatus)) return { key: 'expiring', label: 'Expire bientôt' };
        if (['manquant', 'missing'].includes(storedStatus)) return { key: 'missing', label: 'Manquant' };
        return { key: 'unknown', label: 'Statut non renseigné' };
    }

    function getOwnerPermit(owner, documents) {
        const embeddedPermit = owner?.permis_conduire || owner?.permisConduire || owner?.permis || {};
        const permitDocument = (Array.isArray(documents) ? documents : [])
            .filter((documentItem) => ['permis', 'permis-de-conduire', 'permis-conduire'].includes(
                normalizeDocumentType(documentItem.type)
            ))
            .sort((left, right) => {
                const leftDate = getExpirationDate(left.dateExpiration)?.getTime() || 0;
                const rightDate = getExpirationDate(right.dateExpiration)?.getTime() || 0;
                return rightDate - leftDate;
            })[0];
        const permitData = typeof embeddedPermit === 'string'
            ? { numero: embeddedPermit }
            : embeddedPermit;
        const dateExpiration = permitData.dateExpiration || permitData.date_expiration ||
            owner?.permis_date_expiration || owner?.date_expiration_permis ||
            owner?.dateExpirationPermis || owner?.permisExpiration ||
            permitDocument?.dateExpiration;
        const status = permitData.statut || owner?.permis_statut || owner?.statut_permis ||
            permitDocument?.statut;
        const numero = permitData.numero || permitData.numeroPermis || permitData.numero_permis ||
            owner?.numero_permis || owner?.permis_numero || owner?.numeroPermis || permitDocument?.numero;
        const hasPermit = Boolean(embeddedPermit || permitDocument || dateExpiration || status || numero);
        const source = hasPermit ? { dateExpiration, statut: status } : null;
        const documentStatus = getDocumentDisplayStatus(source);
        const statusResult = documentStatus.key === 'valid' || documentStatus.key === 'expired'
            ? documentStatus
            : { key: 'missing', label: 'Manquant' };

        return { dateExpiration, numero, status: statusResult };
    }

    function renderOwnerPermit(section, owner, documents) {
        const container = section.querySelector('.result-driver-permit');
        if (!container) return;
        container.replaceChildren();

        const permit = getOwnerPermit(owner, documents);
        const item = document.createElement('div');
        item.className = 'result-doc-item';
        const label = document.createElement('strong');
        label.textContent = 'Permis de conduire';
        const metadata = document.createElement('span');
        metadata.className = 'result-doc-meta';
        const expirationDate = getExpirationDate(permit.dateExpiration);
        metadata.textContent = [
            permit.numero || 'Numéro non renseigné',
            expirationDate ? new Intl.DateTimeFormat('fr-FR').format(expirationDate) : 'Expiration non renseignée'
        ].join(' • ');
        const status = document.createElement('span');
        status.className = `result-doc-status result-doc-status-${permit.status.key}`;
        status.textContent = permit.status.label;
        item.append(label, metadata, status);
        container.appendChild(item);
    }

    function formatDocumentList(documents, vehicle, section) {
        const container = section.querySelector('.result-doc-list');
        if (!container) return;
        container.innerHTML = '';

        const requiredDocuments = getRequiredDocuments(vehicle);

        requiredDocuments.forEach((required) => {
            const matchingDocuments = (Array.isArray(documents) ? documents : [])
                .filter((documentItem) => required.aliases.includes(normalizeDocumentType(documentItem.type)))
                .sort((left, right) => {
                    const leftDate = getExpirationDate(left.dateExpiration)?.getTime() || 0;
                    const rightDate = getExpirationDate(right.dateExpiration)?.getTime() || 0;
                    return rightDate - leftDate;
                });
            const storedDocument = matchingDocuments[0] || null;
            let documentItem;
            let status;
            let expirationDate;

            if (storedDocument) {
                documentItem = storedDocument;
                const documentStatus = getDocumentDisplayStatus(documentItem);
                status = ['valid', 'expired'].includes(documentStatus.key)
                    ? documentStatus
                    : { key: 'missing', label: 'Manquant' };
                expirationDate = getExpirationDate(documentItem.dateExpiration);
            } else if (required.vehicleStatusField && required.vehicleExpirationField) {
                const rawStatus = vehicle?.[required.vehicleStatusField];
                const rawExpiration = vehicle?.[required.vehicleExpirationField];
                const storedStatus = normalizeAuditText(rawStatus);
                expirationDate = getExpirationDate(rawExpiration);
                const isExpired = ['expire', 'expired', 'non-conforme', 'non conforme'].includes(storedStatus) ||
                    (expirationDate && expirationDate.getTime() < Date.now());
                const isValid = expirationDate && expirationDate.getTime() >= Date.now() &&
                    (!storedStatus || ['valide', 'valid'].includes(storedStatus));

                status = isExpired
                    ? { key: 'expired', label: 'Expiré' }
                    : isValid
                        ? { key: 'valid', label: 'Valide' }
                        : { key: 'missing', label: 'Manquant' };
                documentItem = rawExpiration || rawStatus
                    ? { dateExpiration: rawExpiration }
                    : null;
            } else {
                documentItem = null;
                status = getDocumentDisplayStatus(documentItem);
                expirationDate = null;
            }

            const item = document.createElement('div');
            item.className = 'result-doc-item';
            const label = document.createElement('strong');
            label.textContent = required.label;
            const metadata = document.createElement('span');
            const dateText = expirationDate
                ? new Intl.DateTimeFormat('fr-FR').format(expirationDate)
                : documentItem ? 'Date non renseignée' : '—';
            metadata.className = 'result-doc-meta';
            metadata.textContent = `${documentItem?.numero || '—'} • ${dateText}`;
            const statusLabel = document.createElement('span');
            statusLabel.className = `result-doc-status result-doc-status-${status.key}`;
            statusLabel.textContent = status.label;
            item.append(label, metadata, statusLabel);
            container.appendChild(item);
        });

        if (documents === null) {
            const error = document.createElement('p');
            error.className = 'result-doc-empty';
            error.textContent = 'Impossible de charger les documents de ce véhicule.';
            container.appendChild(error);
        }
    }

    function setVehicleView(section, vehicle, documents = [], owner = null) {
        const matriculeEl = section.querySelector('.result-matricule');
        const modelEl = section.querySelector('.result-vehicle-model');
        const infoItems = section.querySelectorAll('.result-info-value');
        const statusEl = section.querySelector('.result-status-badge');
        const messageTitle = section.querySelector('.result-message strong');
        const messageText = section.querySelector('.result-message p');
        const status = getVehicleStatusPresentation(vehicle.statut);
        const isGreen = status.kind === 'green';
        const isCritical = status.kind === 'red' || status.kind === 'black';
        const messageTitleText = isGreen
            ? 'Véhicule conforme'
            : status.kind === 'red'
                ? 'Véhicule non conforme'
                : status.kind === 'black'
                    ? 'Véhicule volé'
                    : 'Statut à vérifier';
        const messageBody = isGreen
            ? 'Véhicule en règle.'
            : status.kind === 'red'
                ? 'Le statut enregistré indique que le véhicule est non conforme.'
                : status.kind === 'black'
                    ? 'Véhicule signalé volé.'
                    : `Statut enregistré : ${status.label}`;

        if (matriculeEl) matriculeEl.textContent = vehicle.plaque || vehicle.matricule || '—';
        if (modelEl) modelEl.textContent = [vehicle.marque, vehicle.modele].filter(Boolean).join(' ') || '—';

        if (statusEl) {
            const statusIcon = isGreen
                ? 'M5 12.5 9.5 17 19 7.5'
                : 'M12 3.5 21 18.5a1 1 0 0 1-.87 1.5H3.87A1 1 0 0 1 3 18.5L12 3.5Z M12 9v4M12 16.5h.01';
            const statusClass = status.kind === 'green'
                ? 'result-status-conforme'
                : status.kind === 'red'
                    ? 'result-status-critical'
                    : status.kind === 'black'
                        ? 'result-status-noir'
                        : 'result-status-surveiller';
            statusEl.innerHTML = `<span class="status-mark"><svg viewBox="0 0 24 24"><path d="${statusIcon}"/></svg></span>${status.label}`;
            statusEl.classList.remove('result-status-critical', 'result-status-conforme', 'result-status-surveiller', 'result-status-non-conforme', 'result-status-noir');
            statusEl.classList.add(statusClass);
        }

        if (messageTitle) messageTitle.textContent = messageTitleText;
        if (messageText) messageText.textContent = messageBody;

        const message = section.querySelector('.result-message');
        if (message) {
            message.classList.remove('result-message-conforme', 'result-message-non-conforme', 'result-message-surveiller');
            message.classList.add(isGreen ? 'result-message-conforme' : isCritical ? 'result-message-non-conforme' : 'result-message-surveiller');
        }

        if (infoItems.length > 0) {
            infoItems[0].textContent = vehicle.proprietaire || 'Non renseigné';
        }
        if (infoItems.length > 1) {
            infoItems[1].textContent = vehicle.conducteur || 'Non renseigné';
        }

        formatDocumentList(documents, vehicle, section);
        renderOwnerPermit(section, owner, documents);
        showSection(section);
    }

    async function createAlertEntry(matricule, vehicle) {
        const alerts = JSON.parse(localStorage.getItem('kapitrans-alerts') || '[]');
        const agentName = getCurrentAgentName();
        const entry = {
            id: `alert-${Date.now()}`,
            matricule,
            marque: vehicle.marque || '',
            proprietaire: vehicle.proprietaire || '',
            type: 'controle',
            gravite: 'critique',
            message: `Véhicule signalé: ${matricule}`,
            date: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            statut: 'nouveau',
            agent: agentName
        };

        alerts.push(entry);
        localStorage.setItem('kapitrans-alerts', JSON.stringify(alerts));

        try {
            await addDoc(collection(db, 'alerts'), {
                ...entry,
                agent: agentName,
                date: new Date().toISOString(),
                message: entry.message
            });
            await logAction('Signalement', 'Alerte', `Véhicule ${matricule} — signalé par ${agentName}`);
        } catch (error) {
            console.warn('Impossible d’enregistrer l’alerte dans Firestore.', error);
        }

        return entry;
    }

    function bindActionButtons(vehicle) {
        const verbalizeButton = resultNonConforme?.querySelector('.btn-danger');
        const reportButton = resultNonConforme?.querySelector('[data-report-vehicle]');

        if (verbalizeButton) {
            verbalizeButton.onclick = function () {
                const matricule = encodeURIComponent((vehicle && vehicle.matricule) || input.value.trim().toUpperCase());
                window.location.href = 'agent-verbalize.html?matricule=' + matricule;
            };
        }

        if (reportButton) {
            reportButton.onclick = async function () {
                await createAlertEntry(vehicle.plaque || vehicle.matricule, vehicle);
                if (window.kapitransToast) {
                    window.kapitransToast('Signalement enregistré avec succès.', 'success');
                } else {
                    alert('✅ Signalement enregistré.');
                }
            };
        }
    }

    async function loadVehicleByMatricule(matricule) {
        const snapshot = await getDocs(collection(db, 'vehicules_dgi'));
        const normalizedMatricule = normalizeMatricule(matricule);
        const vehicleDocument = snapshot.docs.find((documentSnapshot) => {
            const data = documentSnapshot.data();
            return normalizeMatricule(data.plaque || data.matricule) === normalizedMatricule;
        });
        if (!vehicleDocument) return null;
        const vehicle = vehicleDocument.data();
        return { id: vehicleDocument.id, ...vehicle, matricule: vehicle.plaque || vehicle.matricule };
    }

    async function loadOwnerForVehicle(matricule) {
        const normalizedMatricule = normalizeMatricule(matricule);
        const snapshot = await getDocs(collection(db, 'utilisateurs'));
        const ownerDocument = snapshot.docs.find((userDocument) => {
            const user = userDocument.data();
            return Array.isArray(user.vehicules_lies) && user.vehicules_lies.some((linkedVehicle) => {
                const linkedMatricule = typeof linkedVehicle === 'string'
                    ? linkedVehicle
                    : linkedVehicle?.plaque || linkedVehicle?.matricule;
                return normalizeMatricule(linkedMatricule) === normalizedMatricule;
            });
        });
        if (!ownerDocument) {
            return { proprietaire: 'Non renseigné', conducteur: 'Non renseigné' };
        }

        const owner = ownerDocument.data();
        const name = owner.nom || owner.name ||
            [owner.prenom, owner.postnom].filter(Boolean).join(' ').trim() ||
            owner.email || 'Non renseigné';
        return {
            ...owner,
            id: ownerDocument.id,
            proprietaire: name,
            conducteur: owner.telephone || owner.phone || 'Non renseigné'
        };
    }

    async function loadDocumentsForVehicle(vehicle, owner = null) {
        const snapshot = await getDocs(collection(db, 'documents'));
        const normalizedMatricule = normalizeMatricule(vehicle.plaque || vehicle.matricule);
        const ownerName = normalizeAuditText(owner?.nom || '');
        const ownerEmail = normalizeAuditText(owner?.email || '');
        return snapshot.docs
            .map((docItem) => ({ id: docItem.id, ...docItem.data() }))
            .filter((docItem) => {
                const linkedVehicleId = String(docItem.vehiculeId || '');
                const linkedMatricule = normalizeMatricule(docItem.plaque || docItem.matricule);
                const isVehicleDocument = (vehicle.id && linkedVehicleId === String(vehicle.id)) ||
                    (linkedMatricule && linkedMatricule === normalizedMatricule);
                const isPermit = ['permis', 'permis-de-conduire', 'permis-conduire'].includes(
                    normalizeDocumentType(docItem.type)
                );
                const linkedOwnerId = String(docItem.proprietaireId || docItem.utilisateurId ||
                    docItem.userId || docItem.ownerId || docItem.uid || '');
                const linkedOwnerEmail = normalizeAuditText(docItem.email || docItem.proprietaireEmail || '');
                const linkedOwnerName = normalizeAuditText(
                    typeof docItem.proprietaire === 'string' ? docItem.proprietaire : docItem.proprietaire?.nom
                );
                const isOwnerPermit = isPermit && owner && (
                    (owner.id && linkedOwnerId === String(owner.id)) ||
                    (ownerEmail && linkedOwnerEmail === ownerEmail) ||
                    (ownerName && linkedOwnerName === ownerName)
                );
                return isVehicleDocument || isOwnerPermit;
            });
    }

    function addRecentSearch(matricule, status) {
        const entries = readRecentSearches();
        const nextEntries = [
            { matricule, status, label: new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) },
            ...entries.filter((entry) => entry.matricule && entry.matricule !== matricule)
        ].slice(0, 5);
        saveRecentSearches(nextEntries);
        renderRecentSearches();
    }

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        const matricule = input.value.trim().toUpperCase();
        if (!matricule) {
            input.focus();
            return;
        }

        let vehicle;
        try {
            vehicle = await loadVehicleByMatricule(matricule);
        } catch (error) {
            console.error('Erreur de recherche Firestore :', error);
            alert(`❌ Impossible de rechercher le véhicule. Vérifiez la connexion et les droits Firestore. ${error.message || ''}`);
            return;
        }
        if (!vehicle) {
            await logAction('Recherche', 'Véhicule', `${matricule} — véhicule non trouvé`);
            alert('❌ Véhicule non trouvé : ' + matricule);
            showSection(resultConforme && resultConforme.style.display !== 'none' ? resultConforme : resultNonConforme);
            return;
        }

        let owner = null;
        try {
            owner = await loadOwnerForVehicle(vehicle.plaque || vehicle.matricule);
            vehicle.proprietaire = owner.proprietaire;
            vehicle.conducteur = owner.conducteur;
        } catch (error) {
            console.error('Erreur de chargement du propriétaire du véhicule :', error);
            vehicle.proprietaire = 'Indisponible';
            vehicle.conducteur = 'Indisponible';
        }
        let documents = null;
        try {
            documents = await loadDocumentsForVehicle(vehicle, owner);
        } catch (error) {
            console.error('Erreur de chargement des documents :', error);
        }
        await logAction('Recherche', 'Véhicule', `${vehicle.matricule} — statut ${vehicle.statut}`);
        const status = getVehicleStatusPresentation(vehicle.statut);
        const section = status.kind === 'green' ? resultConforme : resultNonConforme;
        if (!section) {
            alert('❌ Section de résultat introuvable sur la page.');
            return;
        }

        addRecentSearch(matricule, String(vehicle.statut || '').trim().toLowerCase());
        bindActionButtons(vehicle);
        setVehicleView(section, vehicle, documents, owner);
    });

    renderRecentSearches();
});
