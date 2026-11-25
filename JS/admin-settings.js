const SETTINGS_KEY = 'kapitrans-admin-settings';
const defaultSettings = {
    fineNoInsurance: 50000,
    fineNoInspection: 30000,
    fineNoRegistration: 25000,
    splitInsurers: 75,
    splitState: 20,
    splitKapitrans: 5
};

document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('admin-settings-form');
    const message = document.getElementById('settings-message');
    const splitTotal = document.getElementById('split-total');
    const reloadButton = document.getElementById('reload-settings');
    if (!(form instanceof HTMLFormElement) || !message || !splitTotal || !reloadButton) return;

    function showSplitTotal() {
        const total = ['splitInsurers', 'splitState', 'splitKapitrans']
            .reduce((sum, name) => sum + Number(form.elements.namedItem(name).value || 0), 0);
        const roundedTotal = Math.round(total * 10) / 10;
        splitTotal.textContent = `Total de la répartition : ${new Intl.NumberFormat('fr-FR').format(roundedTotal)} % (doit être égal à 100 %).`;
        return roundedTotal;
    }

    function loadSettings() {
        let settings = defaultSettings;
        try {
            const storedSettings = localStorage.getItem(SETTINGS_KEY);
            if (storedSettings) {
                const parsed = JSON.parse(storedSettings);
                settings = Object.fromEntries(
                    Object.keys(defaultSettings).map((key) => [
                        key,
                        Number.isFinite(Number(parsed[key])) ? Number(parsed[key]) : defaultSettings[key]
                    ])
                );
            }
        } catch (error) {
            console.error('Impossible de charger les paramètres locaux :', error);
            message.textContent = 'Les paramètres enregistrés n’ont pas pu être lus. Les valeurs par défaut sont affichées.';
        }

        Object.entries(settings).forEach(([name, value]) => {
            form.elements.namedItem(name).value = String(value);
        });
        showSplitTotal();
    }

    form.addEventListener('input', showSplitTotal);
    reloadButton.addEventListener('click', function () {
        message.textContent = '';
        loadSettings();
    });

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (!form.reportValidity()) return;

        if (showSplitTotal() !== 100) {
            message.textContent = 'La somme des parts doit être exactement égale à 100 %.';
            return;
        }

        const settings = Object.fromEntries(
            Object.keys(defaultSettings).map((name) => [
                name,
                Number(form.elements.namedItem(name).value)
            ])
        );

        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
            message.textContent = 'Paramètres enregistrés dans ce navigateur uniquement.';
        } catch (error) {
            console.error('Impossible d’enregistrer les paramètres locaux :', error);
            message.textContent = 'Enregistrement impossible dans ce navigateur. Vérifiez ses paramètres de stockage.';
        }
    });

    loadSettings();
});
