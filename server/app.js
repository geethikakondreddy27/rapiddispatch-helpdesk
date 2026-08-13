const path = require('path');
const express = require('express');
const helmet = require('helmet');

const app = express();

app.use(helmet());
app.use(express.json());

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'rapiddispatch-helpdesk'
  });
});

app.use(express.static(path.join(__dirname, '..', 'public')));

module.exports = app;