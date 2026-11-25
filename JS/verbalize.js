import { db } from './firebase.js';
import { logAction } from './audit-log.js';
import { addDoc, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', async function () {
    const form = document.getElementById('verbalize-form');
    if (!form) return;

    function getCurrentUser() {
        try {
            return JSON.parse(localStorage.getItem('kapitrans-user') || 'null');
        } catch (error) {
            console.warn('Impossible de lire le profil de l’agent.', error);
        }
        return null;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const matricule = urlParams.get('matricule') || '';

    const matriculeEl = document.getElementById('verbalize-matricule');
    if (matriculeEl) matriculeEl.textContent = matricule || '—';

    const dateInput = document.getElementById('date-infraction');
    if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];
    let vehicleData = null;

    try {
        if (matricule) {
            const normalizedMatricule = matricule.trim().toUpperCase().replace(/\s+/g, '');
            const vehicleSnapshot = await getDocs(collection(db, 'vehicules_dgi'));
            const vehicleDocument = vehicleSnapshot.docs.find((snapshot) => {
                const vehicle = snapshot.data();
                return String(vehicle.plaque || vehicle.matricule || '').trim().toUpperCase().replace(/\s+/g, '') === normalizedMatricule;
            });
            if (vehicleDocument) {
                const vehicle = vehicleDocument.data();
                vehicleData = { ...vehicle, matricule: vehicle.plaque || vehicle.matricule };
                const marqueEl = document.getElementById('verbalize-marque');
                const ownerEl = document.getElementById('verbalize-proprietaire');
                if (marqueEl) marqueEl.textContent = [vehicle.marque, vehicle.modele].filter(Boolean).join(' ') || '—';
                if (ownerEl) ownerEl.textContent = vehicle.proprietaire || '—';
            }
        }
    } catch (error) {
        console.error('Erreur de lecture du véhicule pour le PV :', error);
    }

    form.addEventListener('submit', async function (e) {
        e.preventDefault();

        const motif = document.getElementById('motif').value.trim();
        const montant = Number(document.getElementById('montant').value);
        const dateInfraction = dateInput?.value || new Date().toISOString().split('T')[0];

        if (!motif || !Number.isFinite(montant) || montant <= 0) {
            alert('❌ Veuillez remplir le motif et le montant.');
            return;
        }

        try {
            const currentUser = getCurrentUser();
            if (currentUser?.role !== 'AGENT' || !currentUser.uid) {
                alert('❌ Seul un agent de contrôle connecté peut créer une amende.');
                return;
            }
            if (!matricule || !vehicleData) {
                alert('❌ Le véhicule doit être trouvé dans le registre DGI avant de créer une amende.');
                return;
            }

            const amendeReference = await addDoc(collection(db, 'amendes'), {
                plaque: vehicleData.plaque || vehicleData.matricule || matricule,
                motif,
                montant,
                statut: 'impayée',
                date: dateInfraction,
                agent_id: currentUser.uid
            });
            await logAction(
                'Création',
                'Amende',
                `${amendeReference.id} — ${matricule} — ${motif} — ${montant} FC`
            );

            await addDoc(collection(db, 'alerts'), {
                matricule: matricule,
                type: 'controle',
                gravite: 'critique',
                message: 'Amende dressée : ' + motif,
                agent: currentUser.nom || currentUser.email || 'Agent',
                date: new Date().toISOString(),
                statut: 'nouvelle'
            });

            alert('✅ Amende enregistrée avec succès !');
            window.location.href = 'agent-history.html';

        } catch (error) {
            console.error(error);
            alert('❌ Erreur : ' + error.message);
        }
    });
});
