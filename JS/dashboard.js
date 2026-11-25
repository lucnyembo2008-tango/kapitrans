import { db } from './firebase.js';
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', async function () {
    function drawMiniChart(selector, values) {
        const path = document.querySelector(selector);
        if (!path) return;
        const source = values.length ? values : [0, 0, 0, 0, 0, 0, 0];
        const max = Math.max(...source, 1);
        const width = 200;
        const height = 44;
        const step = source.length > 1 ? width / (source.length - 1) : width;
        const points = source.map((value, index) => {
            const x = index * step;
            const y = height - 4 - (value / max) * (height - 10);
            return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
        }).join(' ');
        path.setAttribute('d', points);
    }

    function animateCounter(counter, target) {
        if (!counter) return;

        const duration = 1200;
        const start = performance.now();
        const prefix = counter.dataset.prefix || '';
        const suffix = counter.dataset.suffix || '';

        function update(currentTime) {
            const progress = Math.min((currentTime - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const currentValue = Math.round(target * eased);
            counter.textContent = `${prefix}${new Intl.NumberFormat('fr-FR').format(currentValue)}${suffix}`;
            if (progress < 1) requestAnimationFrame(update);
        }

        counter.textContent = `${prefix}0${suffix}`;
        requestAnimationFrame(update);
    }

    function getString(value) {
        return (value === undefined || value === null) ? '' : String(value).trim();
    }

    function isResolvedAlert(status) {
        const normalized = getString(status).toLowerCase();
        return ['resolu', 'résolu', 'resolved', 'traite', 'traité', 'traitee', 'traitee', 'ferme', 'fermé', 'closed', 'close', 'ignore', 'ignoree'].includes(normalized);
    }

    function normalizeVehicleStatus(status) {
        const value = getString(status).toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
        if (['conforme', 'vert', 'green', 'valide', 'valid', 'ok'].includes(value)) return 'conforme';
        if (['surveiller', 'a surveiller', 'orange', 'watch'].includes(value)) return 'surveiller';
        if (['non-conforme', 'non conforme', 'nonconforme', 'rouge', 'red'].includes(value)) return 'non-conforme';
        return value;
    }

    function updateDonutChart(vehicles) {
        const donut = document.querySelector('.donut-chart');
        const centerValue = document.querySelector('.donut-center strong');
        const centerLabel = document.querySelector('.donut-center span');
        const legendValues = document.querySelectorAll('.legend-list strong');

        const conformes = vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'conforme').length;
        const surveiller = vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'surveiller').length;
        const nonConformes = vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'non-conforme').length;
        const total = vehicles.length;

        if (centerValue) centerValue.textContent = String(total);
        if (centerLabel) centerLabel.textContent = total > 1 ? 'véhicules' : 'véhicule';

        if (legendValues.length >= 3) {
            legendValues[0].textContent = String(conformes);
            legendValues[1].textContent = String(surveiller);
            legendValues[2].textContent = String(nonConformes);
        }

        if (donut) {
            donut.classList.toggle('is-empty', total === 0);
            if (total === 0) {
                donut.style.setProperty('--vehicle-nonconforming', '0%');
                donut.style.setProperty('--vehicle-watch', '0%');
                return;
            }

            const nonConformingPercent = (nonConformes / total) * 100;
            const watchPercent = (surveiller / total) * 100;
            donut.style.setProperty('--vehicle-nonconforming', `${nonConformingPercent}%`);
            donut.style.setProperty('--vehicle-watch', `${watchPercent}%`);
        }
    }

    function getEntryDate(entry) {
        const rawDate = entry.date || entry.dateCreation || entry.createdAt || entry.dateInfraction;
        if (!rawDate) return null;
        if (typeof rawDate === 'string') {
            const date = new Date(rawDate);
            return Number.isNaN(date.getTime()) ? null : date;
        }
        if (rawDate.toDate) return rawDate.toDate();
        const date = new Date(rawDate);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function drawActivityChart(history, period = 'week') {
        const line = document.querySelector('.register-chart-line');
        const fill = document.querySelector('.register-chart-fill');
        const labels = document.querySelector('.chart-labels');
        if (!line || !fill) return;

        let counts;
        if (period === 'year') {
            counts = Array.from({ length: 12 }, (_, index) => {
                const date = new Date();
                date.setDate(1);
                date.setMonth(date.getMonth() - (11 - index));
                return {
                    key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
                    label: date.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
                    value: 0
                };
            });
        } else {
            const numberOfDays = period === 'month' ? 30 : 7;
            counts = Array.from({ length: numberOfDays }, (_, index) => {
                const date = new Date();
                date.setHours(0, 0, 0, 0);
                date.setDate(date.getDate() - (numberOfDays - 1 - index));
                const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                return {
                    key,
                    label: numberOfDays === 7
                        ? date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')
                        : date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }),
                    value: 0
                };
            });
        }

        history.forEach((entry) => {
            const date = getEntryDate(entry);
            if (!date) return;
            const key = period === 'year'
                ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
                : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            const matchedPeriod = counts.find((item) => item.key === key);
            if (matchedPeriod) matchedPeriod.value += 1;
        });

        const maxValue = Math.max(...counts.map((day) => day.value), 1);
        const width = 600;
        const height = 240;
        const padding = 18;
        const step = counts.length > 1 ? (width - padding * 2) / (counts.length - 1) : 0;

        const points = counts.map((day, index) => {
            const x = padding + index * step;
            const y = height - padding - (day.value / maxValue) * (height - padding * 2);
            return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
        }).join(' ');

        const area = `${points} L ${padding + step * (counts.length - 1)} ${height - padding} L ${padding} ${height - padding} Z`;
        line.setAttribute('d', points);
        fill.setAttribute('d', area);

        if (labels) {
            labels.innerHTML = counts.map((day, index) => {
                if (counts.length === 30 && index % 5 !== 0 && index !== counts.length - 1) return '';
                return `<span>${day.label}</span>`;
            }).join('');
        }
    }

    try {
        const [vehiclesSnap, usersSnap, alertsSnap, historySnap, pvsSnap] = await Promise.all([
            getDocs(collection(db, 'vehicules_dgi')),
            getDocs(collection(db, 'users')),
            getDocs(collection(db, 'alerts')),
            getDocs(collection(db, 'history')),
            getDocs(collection(db, 'amendes'))
        ]);

        const vehicles = vehiclesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        const users = usersSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        const alerts = alertsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        const history = historySnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        const pvs = pvsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));

        const totalVehicles = vehicles.length;
        const activeAgents = users.filter((user) => getString(user.role).toUpperCase() === 'AGENT').length;
        const activeAlerts = alerts.filter((alert) => !isResolvedAlert(alert.statut)).length;

        const counters = document.querySelectorAll('.stat-number');
        const valuesByDataStat = {
            vehicles: totalVehicles,
            agents: activeAgents,
            pvs: pvs.length,
            alerts: activeAlerts
        };

        counters.forEach((counter) => {
            const target = valuesByDataStat[counter.dataset.stat] ?? 0;
            animateCounter(counter, target);
        });

        updateDonutChart(vehicles);
        drawActivityChart(history);
        drawMiniChart('.mini-chart--purple', [
            vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'conforme').length,
            vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'surveiller').length,
            vehicles.filter((vehicle) => normalizeVehicleStatus(vehicle.statut) === 'non-conforme').length,
            vehicles.length
        ]);
        drawMiniChart('.mini-chart--blue', [
            users.filter((user) => getString(user.role).toUpperCase() === 'SUPERVISEUR').length,
            users.filter((user) => getString(user.role).toUpperCase() === 'AGENT').length,
            users.filter((user) => getString(user.role).toUpperCase() === 'DGI').length,
            users.length
        ]);
        drawMiniChart('.mini-chart--green', pvs.map((_, index) => index + 1).slice(-7));
        drawMiniChart('.mini-chart--amber', alerts.map((alert, index) => isResolvedAlert(alert.statut) ? 0 : index + 1).slice(-7));

        const periodSelect = document.querySelector('#register-activity-period');
        periodSelect?.addEventListener('change', () => {
            drawActivityChart(history, periodSelect.value);
            const chart = document.querySelector('.register-chart');
            chart?.setAttribute('aria-label', `Activité du registre : ${periodSelect.options[periodSelect.selectedIndex].text}`);
        });
    } catch (error) {
        console.error('Erreur Dashboard Firebase :', error);
        document.querySelectorAll('.stat-number').forEach((counter) => {
            animateCounter(counter, 0);
        });
        updateDonutChart([]);
    }
});
