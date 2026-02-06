require('dotenv').config();
const express = require('express');
const connectDB = require('./config/db');
const routes = require('./routes');

const app = express();

// Middleware para parsing de JSON
app.use(express.json());

// Rotas
app.use('/', routes);

// Conecta ao banco e inicia o servidor apenas se não for ambiente de teste
if (process.env.NODE_ENV !== 'test') {
  connectDB();

  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
  });
}

module.exports = app;
