import { auth, db } from './firebase.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

function waitForAuthenticatedUser() {
    return new Promise((resolve, reject) => {
        let unsubscribe = function () {};
        unsubscribe = onAuthStateChanged(auth, function (user) {
            unsubscribe();
            resolve(user);
        }, function (error) {
            unsubscribe();
            reject(error);
        });
    });
}

function getSessionRole(user) {
    try {
        const session = JSON.parse(localStorage.getItem('kapitrans-user') || 'null');
        if (!session || session.uid !== user.uid) return null;

        const role = String(session.role || '').trim().toLowerCase();
        return role === 'admin' || role === 'agent' ? role : null;
    } catch (error) {
        console.warn('Impossible de lire le rôle de la session utilisateur.', error);
        return null;
    }
}

async function getCurrentRole() {
    const user = auth.currentUser || await waitForAuthenticatedUser();
    if (!user) return null;

    const sessionRole = getSessionRole(user);
    if (sessionRole) return sessionRole;

    const userSnapshot = await getDoc(doc(db, 'users', user.uid));
    if (!userSnapshot.exists()) {
        throw new Error('Profil utilisateur introuvable dans Firestore.');
    }

    return String(userSnapshot.data().role || '').trim().toLowerCase();
}

const initialNavigation = document.querySelector('#admin-sidebar .sidebar-nav');
if (initialNavigation) initialNavigation.style.visibility = 'hidden';

document.addEventListener('DOMContentLoaded', async function () {
    const toggle = document.querySelector('.menu-toggle');
    const layout = document.querySelector('.admin-layout');
    const sidebar = document.querySelector('#admin-sidebar');
    const navigation = sidebar && sidebar.querySelector('.sidebar-nav');
    if (!navigation) return;

    navigation.style.visibility = 'hidden';
    let role = null;
    try {
        role = await getCurrentRole();
    } catch (error) {
        console.error('Impossible de charger le rôle utilisateur pour la navigation.', error);
    }

    if (document.body.classList.contains('admin-body') && navigation) {
        const adminLinks = [
            {
                href: 'admin-payments.html',
                label: 'Paiements & Grand Livre',
                icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>'
            },
            {
                href: 'admin-partners.html',
                label: 'Partenaires',
                icon: '<path d="M16 11a4 4 0 0 0-8 0v1a4 4 0 0 0 8 0zM3 20c0-3 2-5 5-5m13 5c0-3-2-5-5-5M7 5l2 2m8-2-2 2"/>'
            },
            {
                href: 'admin-reports.html',
                label: 'Rapports',
                icon: '<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 16v-3m4 3v-6m4 6v-4"/>'
            },
            {
                href: 'admin-disputes.html',
                label: 'Litiges',
                icon: '<path d="M12 3 2.8 20h18.4L12 3ZM12 9v5m0 3h.01"/>'
            },
            {
                href: 'admin-settings.html',
                label: 'Paramètres',
                icon: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.8Z"/>'
            }
        ];

        const coreAdminLinks = [
            {
                href: 'admin-dashboard.html',
                label: 'Tableau de bord',
                icon: '<path d="M4 19V5M4 19h16M8 16v-4M12 16V8M16 16v-7M20 16v-4"/>'
            },
            {
                href: 'admin-users.html',
                label: 'Utilisateurs',
                icon: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3.5 19c.5-3 2.4-4.5 5.5-4.5s5 1.5 5.5 4.5M14 15c3.5-1 6 .6 6.5 3.5"/>'
            },
            {
                href: 'admin-vehicles.html',
                label: 'Véhicules',
                icon: '<path d="m5 16 1.5-6h11L19 16M4 16h16v3H4zM7 19v1M17 19v1M7 13h10"/>'
            },
            {
                href: 'admin-pvs.html',
                label: 'Procès-verbaux',
                icon: '<path d="M6 3h9l3 3v15H6zM14 3v4h4M9 12h6M9 16h6"/>'
            },
            {
                href: 'admin-documents.html',
                label: 'Documents',
                icon: '<path d="M6 3h9l3 3v15H6zM14 3v4h4M9 12h6M9 16h6"/>'
            },
            {
                href: 'admin-cessions.html',
                label: 'Cessions',
                icon: '<path d="M4 8h12l-3-3M20 16H8l3 3"/>'
            },
            {
                href: 'admin-alerts.html',
                label: 'Alertes',
                icon: '<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>'
            },
            {
                href: 'admin-audit.html',
                label: "Journal d'audit",
                icon: '<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/>'
            },
            {
                href: 'admin-iot.html',
                label: 'Infrastructure IoT',
                icon: '<circle cx="12" cy="12" r="3"/><path d="M5.6 5.6a9 9 0 0 0 0 12.8m12.8 0a9 9 0 0 0 0-12.8"/>'
            },
            {
                href: 'admin-blacklist.html',
                label: 'Véhicules Volés (Blacklist)',
                icon: '<path d="M5 5h14v14H5zM8 8l8 8M16 8l-8 8"/>'
            }
        ];

        const agentLinks = [
            {
                href: 'agent-search.html',
                label: 'Recherche véhicule',
                icon: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>'
            },
            {
                href: 'agent-history.html',
                label: 'Mes vérifications',
                icon: '<path d="M5 5h14v14H5zM8 9h8M8 13h8"/>'
            },
            {
                href: 'agent-profile.html',
                label: 'Mon profil',
                icon: '<circle cx="12" cy="8" r="4"/><path d="M4 19c1.4-2.9 4.1-4.5 8-4.5S18.6 16.1 20 19"/>'
            }
        ];

        function ensureLinks(items) {
            items.forEach(function (item) {
                let link = navigation.querySelector('a[href="' + item.href + '"]');
                if (!link) {
                    link = document.createElement('a');
                    link.href = item.href;
                    link.className = 'sidebar-link';

                    const icon = document.createElement('span');
                    icon.className = 'sidebar-icon';
                    icon.setAttribute('aria-hidden', 'true');
                    icon.innerHTML = '<svg viewBox="0 0 24 24">' + item.icon + '</svg>';

                    link.append(icon, document.createTextNode(item.label));
                    navigation.append(link);
                }

                if (window.location.pathname.endsWith(item.href)) {
                    link.classList.add('active');
                    link.setAttribute('aria-current', 'page');
                }
            });
        }

        if (role === 'admin') ensureLinks(coreAdminLinks.concat(adminLinks));
        if (role === 'agent') ensureLinks(agentLinks);

        const agentHrefs = new Set(agentLinks.map((item) => item.href));
        Array.from(navigation.querySelectorAll('a.sidebar-link')).forEach((link) => {
            const href = link.getAttribute('href');
            if ((role === 'agent' && !agentHrefs.has(href)) ||
                (role === 'admin' && agentHrefs.has(href)) ||
                (role !== 'admin' && role !== 'agent')) {
                link.remove();
            }
        });

        const adminNavigationGroups = [
            {
                label: 'Vue d’ensemble',
                links: ['admin-dashboard.html']
            },
            {
                label: 'Opérations',
                links: [
                    'admin-users.html',
                    'admin-vehicles.html',
                    'admin-pvs.html',
                    'admin-documents.html',
                    'admin-cessions.html',
                    'admin-alerts.html'
                ]
            },
            {
                label: 'Contrôle & sécurité',
                links: ['admin-blacklist.html', 'admin-iot.html', 'admin-audit.html']
            },
            {
                label: 'Administration',
                links: [
                    'admin-payments.html',
                    'admin-partners.html',
                    'admin-reports.html',
                    'admin-disputes.html',
                    'admin-settings.html'
                ]
            }
        ];
        const navigationGroups = role === 'agent'
            ? [{ label: 'Espace agent', links: agentLinks.map((item) => item.href) }]
            : role === 'admin'
                ? adminNavigationGroups
                : [];
        const linksByHref = new Map(
            Array.from(navigation.querySelectorAll('a.sidebar-link'))
                .map((link) => [link.getAttribute('href'), link])
        );
        const allNavigationLinks = Array.from(navigation.querySelectorAll('a.sidebar-link'));
        allNavigationLinks.forEach((link) => {
            const textNode = Array.from(link.childNodes)
                .find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
            if (!textNode) return;

            const label = textNode.textContent.trim();
            const labelElement = document.createElement('span');
            labelElement.className = 'sidebar-link-label';
            labelElement.textContent = label;
            link.replaceChild(labelElement, textNode);
            link.setAttribute('aria-label', label);
            link.title = label;
        });
        const orderedLinks = new Set();
        const groupedNavigation = document.createDocumentFragment();

        navigationGroups.forEach(function (group) {
            const groupLinks = group.links
                .map((href) => linksByHref.get(href))
                .filter(Boolean);
            if (!groupLinks.length) return;

            const section = document.createElement('div');
            section.className = 'sidebar-nav-group';
            section.setAttribute('role', 'group');
            section.setAttribute('aria-label', group.label);
            const heading = document.createElement('p');
            heading.className = 'sidebar-nav-heading';
            heading.textContent = group.label;
            section.appendChild(heading);
            groupLinks.forEach((link) => {
                orderedLinks.add(link);
                section.appendChild(link);
            });
            groupedNavigation.appendChild(section);
        });

        const ungroupedLinks = allNavigationLinks.filter((link) => !orderedLinks.has(link));
        if (ungroupedLinks.length) {
            const section = document.createElement('div');
            section.className = 'sidebar-nav-group';
            section.setAttribute('role', 'group');
            section.setAttribute('aria-label', 'Autres');
            const heading = document.createElement('p');
            heading.className = 'sidebar-nav-heading';
            heading.textContent = 'Autres';
            section.appendChild(heading);
            ungroupedLinks.forEach((link) => section.appendChild(link));
            groupedNavigation.appendChild(section);
        }

        navigation.replaceChildren(groupedNavigation);
    }
    navigation.style.visibility = 'visible';

    if (!toggle || !layout || !sidebar || !navigation) return;

    const closeButton = document.createElement('button');
    closeButton.className = 'sidebar-close';
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Fermer le menu');
    closeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    sidebar.prepend(closeButton);

    const collapseButton = document.createElement('button');
    collapseButton.className = 'sidebar-collapse-toggle';
    collapseButton.type = 'button';
    collapseButton.setAttribute('aria-controls', 'admin-sidebar');
    collapseButton.setAttribute('aria-expanded', 'true');
    collapseButton.setAttribute('aria-label', 'Réduire le menu');
    collapseButton.title = 'Réduire le menu';
    collapseButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span class="sidebar-collapse-label">Réduire le menu</span>';
    sidebar.appendChild(collapseButton);

    const header = document.querySelector('.main-header');
    const accountName = header && header.querySelector('.admin-name');
    const accountRole = header && header.querySelector('.admin-badge');
    const logoutLink = header && header.querySelector('.btn-logout');
    if (accountName && accountRole && logoutLink && navigation) {
        const accountProfile = document.createElement('div');
        accountProfile.className = 'sidebar-profile';
        accountProfile.setAttribute('role', 'group');
        accountProfile.setAttribute('aria-label', 'Compte utilisateur');

        const accountAvatar = sidebar.querySelector('.sidebar-logo');
        if (accountAvatar) {
            const avatar = accountAvatar.cloneNode();
            avatar.className = 'sidebar-avatar';
            avatar.alt = '';
            avatar.setAttribute('aria-hidden', 'true');
            accountProfile.append(avatar);
        }

        const accountDetails = document.createElement('div');
        accountDetails.className = 'sidebar-profile-details';
        accountDetails.append(accountName, accountRole);
        accountProfile.append(accountDetails);
        navigation.before(accountProfile);

        const accountFooter = document.createElement('div');
        accountFooter.className = 'sidebar-account';
        accountFooter.setAttribute('role', 'group');
        accountFooter.setAttribute('aria-label', 'Actions du compte');

        logoutLink.insertAdjacentHTML(
            'afterbegin',
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg>'
        );
        const logoutText = Array.from(logoutLink.childNodes)
            .find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        if (logoutText) {
            const logoutLabel = document.createElement('span');
            logoutLabel.className = 'sidebar-account-label';
            logoutLabel.textContent = logoutText.textContent.trim();
            logoutLink.replaceChild(logoutLabel, logoutText);
        }
        accountFooter.append(logoutLink);
        sidebar.append(accountFooter);
    }

    const desktopSidebar = window.matchMedia('(min-width: 1024px)');

    function setSidebarCollapsed(isCollapsed) {
        layout.classList.toggle('sidebar-collapsed', isCollapsed);
        collapseButton.setAttribute('aria-expanded', String(!isCollapsed));
        collapseButton.setAttribute('aria-label', isCollapsed ? 'Développer le menu' : 'Réduire le menu');
        collapseButton.title = isCollapsed ? 'Développer le menu' : 'Réduire le menu';
        collapseButton.querySelector('.sidebar-collapse-label').textContent =
            isCollapsed ? 'Développer le menu' : 'Réduire le menu';
        toggle.setAttribute('aria-expanded', String(!isCollapsed));
        toggle.setAttribute('aria-label', isCollapsed ? 'Développer le menu' : 'Réduire le menu');
    }

    function setSidebarOpen(isOpen) {
        if (desktopSidebar.matches) {
            layout.classList.remove('sidebar-open');
            sidebar.inert = false;
            sidebar.setAttribute('aria-hidden', 'false');
            document.body.classList.remove('sidebar-drawer-open');
            setSidebarCollapsed(!isOpen);
            return;
        }

        layout.classList.toggle('sidebar-open', isOpen);
        sidebar.inert = !isOpen;
        sidebar.setAttribute('aria-hidden', String(!isOpen));
        document.body.classList.toggle('sidebar-drawer-open', isOpen);
        toggle.setAttribute('aria-expanded', String(isOpen));
        toggle.setAttribute('aria-label', isOpen ? 'Fermer le menu' : 'Ouvrir le menu');
    }

    function syncSidebarMode() {
        if (desktopSidebar.matches) {
            layout.classList.remove('sidebar-open');
            sidebar.inert = false;
            sidebar.setAttribute('aria-hidden', 'false');
            document.body.classList.remove('sidebar-drawer-open');
            setSidebarCollapsed(layout.classList.contains('sidebar-collapsed'));
            return;
        }

        setSidebarCollapsed(false);
        setSidebarOpen(false);
    }

    syncSidebarMode();
    if (desktopSidebar.addEventListener) {
        desktopSidebar.addEventListener('change', syncSidebarMode);
    } else {
        desktopSidebar.addListener(syncSidebarMode);
    }

    toggle.addEventListener('click', function () {
        if (desktopSidebar.matches) {
            setSidebarCollapsed(!layout.classList.contains('sidebar-collapsed'));
        } else {
            setSidebarOpen(toggle.getAttribute('aria-expanded') !== 'true');
        }
    });

    collapseButton.addEventListener('click', function () {
        setSidebarCollapsed(!layout.classList.contains('sidebar-collapsed'));
    });

    closeButton.addEventListener('click', function () {
        setSidebarOpen(false);
        toggle.focus();
    });

    document.addEventListener('click', function (event) {
        if (
            !desktopSidebar.matches &&
            toggle.getAttribute('aria-expanded') === 'true' &&
            !sidebar.contains(event.target) &&
            !toggle.contains(event.target)
        ) {
            setSidebarOpen(false);
        }
    });

    document.addEventListener('keydown', function (event) {
        if (!desktopSidebar.matches && event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
            setSidebarOpen(false);
            toggle.focus();
        }
    });
});
