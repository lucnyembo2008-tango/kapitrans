import { auth, db } from './firebase.js';
import { signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', function () {
    const form = document.querySelector('.login-form');
    if (!form) return;

    const message = document.getElementById('login-message');
    const submitButton = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async function (e) {
        e.preventDefault();

        setMessage('');
        submitButton.disabled = true;
        try {
            const userCredential = await signInWithEmailAndPassword(auth, getEmail(), getPassword());
            await finishLogin(userCredential.user);
        } catch (error) {
            showLoginError(error);
        } finally {
            submitButton.disabled = false;
        }
    });

    function getEmail() {
        return document.getElementById('email').value.trim().toLowerCase();
    }

    function getPassword() {
        return document.getElementById('password').value;
    }

    async function finishLogin(user) {
        const docSnap = await getDoc(doc(db, 'users', user.uid));
        if (!docSnap.exists()) {
            await signOut(auth);
            localStorage.removeItem('kapitrans-user');
            setMessage('Profil introuvable dans la base de données. Contactez l’assistance.');
            return;
        }

        const userData = docSnap.data();
        const role = userData.role;
        if (role !== 'ADMIN' && role !== 'AGENT') {
            await signOut(auth);
            localStorage.removeItem('kapitrans-user');
            setMessage('Cet espace est réservé aux administrateurs et aux agents.');
            return;
        }

        setMessage('Connexion réussie. Redirection...', true);
        localStorage.setItem('kapitrans-user', JSON.stringify({
            uid: user.uid,
            email: user.email,
            nom: userData.nom,
            role
        }));
        window.setTimeout(function () {
            if (role === 'ADMIN') window.location.href = 'admin-dashboard.html';
            else window.location.href = 'agent-search.html';
        }, 1500);
    }

    function setMessage(text, success) {
        const messageText = message.querySelector('.login-notice-message');
        const messageIcon = message.querySelector('.login-notice-icon');
        if (!text) {
            message.hidden = true;
            message.className = 'login-notice';
            messageText.textContent = '';
            messageIcon.textContent = '';
            return;
        }

        message.hidden = false;
        message.className = `login-notice ${success ? 'login-notice-success' : 'login-notice-error'}`;
        messageText.textContent = text;
        messageIcon.textContent = success ? '✓' : '!';
    }

    function getAuthErrorMessage(error) {
        if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(error.code)) {
            return 'Email ou mot de passe incorrect. Vérifiez vos identifiants puis réessayez.';
        }
        if (error.code === 'auth/too-many-requests') {
            return 'Trop de tentatives. Patientez avant de réessayer.';
        }
        return 'L’opération est momentanément impossible. Vérifiez votre réseau puis réessayez.';
    }
    function showLoginError(error) {
        console.error('Erreur lors de la connexion :', error);
        console.error('Erreur lors de la connexion :', error);
        setMessage(getAuthErrorMessage(error));
    }
});
