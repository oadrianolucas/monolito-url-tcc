# Monolito URL Shortener

API Monolítica de Encurtador de Links em Node.js.

> **Contexto TCC:** Este projeto faz parte do Trabalho de Conclusão de Curso "Padrões de Projeto no Desenvolvimento Back-end Aplicados à Arquitetura de Microsserviços" e serve como **baseline de comparação** com a implementação em microsserviços.

---

## Objetivo no TCC

Este monolito foi desenvolvido para demonstrar:

1. **Limitações de arquiteturas monolíticas** sob alta carga
2. **Problemas de acoplamento** entre camadas
3. **Dificuldades de testabilidade** com dependências diretas
4. **Contraposição** aos padrões de projeto aplicados em microsserviços

---

## Arquitetura

### Estrutura do Projeto (MVC Básico)

```
monolito-url/
├── src/
│   ├── app.js                  # Ponto de entrada da aplicação
│   ├── config/
│   │   └── db.js               # Configuração do MongoDB
│   ├── controllers/
│   │   └── urlController.js    # Lógica de negócio + HTTP
│   ├── models/
│   │   └── Url.js              # Schema Mongoose
│   ├── routes/
│   │   └── index.js            # Definição de rotas
│   ├── services/
│   │   └── IdEncoder.js        # Serviço de encoding (não utilizado)
│   └── tests/
│       ├── api.test.js         # Testes Jest
│       └── k6/
│           └── stress-test-tcc.js  # Teste de carga
├── Dockerfile
├── docker-compose.yml
└── package.json
```

### Diagrama de Dependências

```
┌─────────────────────────────────────────────────┐
│                   app.js                        │
│  ┌───────────┐  ┌───────────┐  ┌────────────┐  │
│  │  routes   │──│ controller│──│   model    │  │
│  │           │  │           │  │ (Mongoose) │  │
│  └───────────┘  └───────────┘  └─────┬──────┘  │
│                                      │         │
│                               ┌──────▼──────┐  │
│                               │   MongoDB   │  │
│                               └─────────────┘  │
└─────────────────────────────────────────────────┘

Todas as dependências apontam para baixo (acoplamento direto)
```

---

## Problemas Identificados (Para Análise no TCC)

| Problema                     | Descrição                                        | Impacto                       |
| ---------------------------- | ------------------------------------------------ | ----------------------------- |
| **Alto Acoplamento**         | Controller acessa diretamente o Mongoose         | Difícil trocar banco de dados |
| **Baixa Testabilidade**      | Dependência direta do MongoDB                    | Testes requerem banco real    |
| **Violação SRP**             | Controller faz validação, negócio e persistência | Difícil manutenção            |
| **Sem Separação de Camadas** | Lógica misturada em um arquivo                   | Código difícil de evoluir     |
| **Escalabilidade Limitada**  | Escala apenas verticalmente                      | Gargalo de performance        |
| **Sem Cache**                | Toda requisição vai ao banco                     | Latência alta em leituras     |

### Código do Controller (Demonstração de Acoplamento)

```javascript
// urlController.js - Versão Monolítica
const Url = require("../models/Url");

const shortenUrl = async (req, res) => {
  const { originalUrl } = req.body;

  // Validação misturada com lógica de negócio
  if (!originalUrl) {
    return res.status(400).json({ error: "URL original é obrigatória" });
  }

  try {
    // Acesso direto ao banco de dados (Mongoose)
    let url = await Url.findOne({ originalUrl });

    if (url) {
      return res.status(200).json(url);
    }

    // Criação acoplada ao framework
    url = new Url({ originalUrl });
    await url.save();

    res.status(201).json(url);
  } catch (error) {
    res.status(500).json({ error: "Erro interno do servidor" });
  }
};
```

---

## Tecnologias Utilizadas

| Tecnologia | Versão | Propósito             |
| ---------- | ------ | --------------------- |
| Node.js    | 22.x   | Runtime JavaScript    |
| Express    | 5.2.1  | Framework HTTP        |
| MongoDB    | 7.x    | Banco de dados        |
| Mongoose   | 8.22.0 | ODM para MongoDB      |
| shortid    | 2.2.17 | Geração de IDs curtos |
| Jest       | 30.x   | Framework de testes   |
| K6         | -      | Testes de carga       |

---

## Requisitos

- Node.js 20+
- MongoDB 7+ (ou Docker)
- K6 (opcional, para testes de carga)

---

## Instalação e Execução

### Com Docker (Recomendado)

```bash
# Subir aplicação + MongoDB
docker compose up -d

# Verificar logs
docker compose logs -f app

# Parar serviços
docker compose down
```

### Sem Docker

```bash
# Instalar dependências
npm install

# Configurar ambiente
cp .env.example .env

# Iniciar MongoDB localmente
mongod

# Iniciar aplicação
npm run dev
```

---

## Configuração

Crie um arquivo `.env` na raiz do projeto:

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://localhost:27017/url-shortener
```

---

## Endpoints da API

| Método | Rota         | Descrição                     |
| ------ | ------------ | ----------------------------- |
| POST   | /api/shorten | Cria URL encurtada            |
| GET    | /:code       | Redireciona para URL original |

### POST /api/shorten

Encurta uma URL.

**Request:**

```json
{
  "originalUrl": "https://www.exemplo.com"
}
```

**Response (201):**

```json
{
  "_id": "...",
  "originalUrl": "https://www.exemplo.com",
  "shortCode": "abc123",
  "clicks": 0,
  "createdAt": "2026-02-02T...",
  "updatedAt": "2026-02-02T..."
}
```

### GET /:code

Redireciona para a URL original (HTTP 302).

---

## Scripts Disponíveis

| Comando                  | Descrição                          |
| ------------------------ | ---------------------------------- |
| `npm start`              | Inicia o servidor em modo produção |
| `npm run dev`            | Inicia com hot-reload (nodemon)    |
| `npm test`               | Executa os testes com Jest         |
| `npm test -- --watch`    | Executa os testes em modo watch    |
| `npm test -- --coverage` | Executa com relatório de cobertura |

---

## Testes

### Testes Unitários (Jest)

```bash
npm test
```

### Testes de Carga (K6)

O arquivo `src/tests/k6/stress-test-tcc.js` contém um teste de carga sofisticado para análise de performance.

```bash
# Instalar K6
# https://k6.io/docs/getting-started/installation/

# Executar teste de carga
k6 run src/tests/k6/stress-test-tcc.js
```

**Cenários de Carga:**

| Fase        | Duração | VUs  | Objetivo       |
| ----------- | ------- | ---- | -------------- |
| Aquecimento | 30s     | 100  | Warm-up        |
| Moderada    | 1m      | 200  | Baseline       |
| Alta        | 1m      | 400  | Stress         |
| Muito Alta  | 1m      | 600  | Breaking point |
| Extrema     | 1m      | 800  | Limite         |
| Pico        | 1m      | 1000 | Máximo         |
| Recuperação | 30s     | 200  | Cool down      |

**Métricas Coletadas:**

- `create_duration` - Tempo de criação (escrita)
- `access_duration` - Tempo de redirecionamento (leitura)
- `viral_access_duration` - Tempo de acesso repetido (cache miss)

---

## Comparação com Microsserviços

Este monolito serve como baseline para comparação com a arquitetura de microsserviços do TCC.

| Aspecto               | Monolito           | Microsserviços                           |
| --------------------- | ------------------ | ---------------------------------------- |
| **Padrões GoF**       | Nenhum             | Singleton, Repository, Factory, Strategy |
| **Arquitetura**       | MVC Básico         | Hexagonal (Ports & Adapters)             |
| **Testabilidade**     | Baixa (deps reais) | Alta (mocks)                             |
| **Escalabilidade**    | Vertical           | Horizontal                               |
| **Cache**             | Nenhum             | Redis                                    |
| **Traceabilidade**    | Nenhuma            | Correlation ID                           |
| **Rate Limiting**     | Nenhum             | 3 níveis                                 |
| **Versionamento API** | Nenhum             | URL Path (/v1)                           |

---

## Repositórios Relacionados (TCC)

| Repositório                      | Descrição                   |
| -------------------------------- | --------------------------- |
| `monolito-url`                   | Este repositório (baseline) |
| `repo-url-shortener-service`     | Microsserviço de escrita    |
| `repo-url-redirect-service`      | Microsserviço de leitura    |
| `repo-url-shortener-api-gateway` | API Gateway                 |
| `repo-url-shortener-infra-ops`   | Infraestrutura Docker       |
| `repo-docs`                      | Documentação do TCC         |

---

## Licença

Projeto acadêmico - TCC MBA Engenharia de Software
