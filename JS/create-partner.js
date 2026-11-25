import { db } from './firebase.js';
import { getApp, initializeApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { addDoc, collection } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const firebaseConfig = getApp().options;
const appSecondary = initializeApp(firebaseConfig, 'Secondary');
const authSecondary = getAuth(appSecondary);

document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('create-partner-form');
    if (!form) return;

    const statusMessage = document.getElementById('create-partner-status');
    const submitButton = form.querySelector('button[type="submit"]');

    function showStatus(message, type) {
        if (!statusMessage) return;
        statusMessage.textContent = message;
        statusMessage.className = `form-feedback form-feedback-${type}`;
        statusMessage.hidden = false;
    }

    form.addEventListener('submit', async function (event) {
        event.preventDefault();

        const nomEntreprise = form.querySelector('input[name="nom_entreprise"]').value.trim();
        const type = form.querySelector('select[name="type"]').value;
        const email = form.querySelector('input[name="email"]').value.trim().toLowerCase();
        const passwordInput = form.querySelector('#partner-password');
        const password = passwordInput.value;
        const telephone = form.querySelector('#partner-phone').value.trim();

        if (!nomEntreprise || !type || !email) {
            showStatus('Veuillez renseigner le nom, le type et l’email du partenaire.', 'error');
            return;
        }

        if (password.length < 6) {
            console.warn('Création du partenaire interrompue : le mot de passe doit contenir au moins 6 caractères.');
            window.alert('Le mot de passe provisoire doit contenir au moins 6 caractères.');
            passwordInput.focus();
            return;
        }

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = 'Enregistrement...';
        }

        let authAccountCreated = false;
        let partnerCreated = false;
        try {
            console.log('Création du compte partenaire dans Firebase Authentication...');
            await createUserWithEmailAndPassword(authSecondary, email, password);
            authAccountCreated = true;
            console.log('Compte partenaire créé dans Firebase Authentication.');

            console.log('Enregistrement des informations du partenaire dans Firestore...');
            await addDoc(collection(db, 'partenaires'), {
                nom_entreprise: nomEntreprise,
                type: type,
                email: email,
                telephone: telephone,
                dateCreation: new Date().toISOString()
            });
            partnerCreated = true;
            console.log('Informations du partenaire enregistrées dans Firestore.');
        } catch (error) {
            console.error('Erreur lors de la création du partenaire :', error);
            const message = error.code === 'auth/email-already-in-use'
                ? 'Cette adresse email est déjà utilisée.'
                : authAccountCreated
                    ? 'Le compte d’accès a été créé, mais les informations du partenaire n’ont pas pu être enregistrées. Contactez un administrateur.'
                    : 'Impossible de créer le compte du partenaire. Vérifiez votre connexion ou vos autorisations.';
            showStatus(message, 'error');
        } finally {
            try {
                await signOut(authSecondary);
                console.log('Instance Firebase secondaire déconnectée.');
            } catch (error) {
                console.error('Erreur lors de la déconnexion de l’instance Firebase secondaire :', error);
            }
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Créer le partenaire';
            }
        }

        if (partnerCreated) {
            window.alert('Partenaire créé avec succès !');
            window.location.href = 'admin-partners.html';
        }
    });
});
