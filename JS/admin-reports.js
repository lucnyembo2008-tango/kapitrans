document.addEventListener('DOMContentLoaded', function () {
    const table = document.getElementById('report-table');
    const status = document.getElementById('report-status');
    const date = document.getElementById('report-date');
    const generateButton = document.getElementById('generate-report');
    const excelButton = document.getElementById('export-excel');
    const pdfButton = document.getElementById('export-pdf');
    if (!table || !status || !date || !generateButton || !excelButton || !pdfButton) return;

    function getRows() {
        return Array.from(table.rows).map((row) =>
            Array.from(row.cells).map((cell) => cell.textContent.trim())
        );
    }

    function escapeCsv(value) {
        return `"${String(value).replace(/"/g, '""')}"`;
    }

    generateButton.addEventListener('click', function () {
        const generatedAt = new Intl.DateTimeFormat('fr-FR', {
            dateStyle: 'long',
            timeStyle: 'short'
        }).format(new Date());
        date.textContent = generatedAt;
        status.textContent = `Rapport généré le ${generatedAt} (${table.tBodies[0].rows.length} lignes d’exemple).`;
    });

    excelButton.addEventListener('click', function () {
        const csv = `\uFEFF${getRows().map((row) => row.map(escapeCsv).join(';')).join('\r\n')}`;
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `kapitrans-rapport-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.append(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        status.textContent = 'Export CSV compatible avec Excel téléchargé.';
    });

    pdfButton.addEventListener('click', function () {
        window.print();
    });
});
