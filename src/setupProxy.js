// Wird nur vom Dev-Server (npm start) geladen: stellt die Vercel-Funktion lokal bereit.
const express = require('express');
const riskPreview = require('../api/risk-preview');

module.exports = (app) => {
    app.use('/api/risk-preview', express.json(), riskPreview);
};
