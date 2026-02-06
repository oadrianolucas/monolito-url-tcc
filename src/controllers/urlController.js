const Url = require("../models/Url");

const shortenUrl = async (req, res) => {
  const { originalUrl } = req.body;

  if (!originalUrl) {
    return res.status(400).json({ error: "URL original é obrigatória" });
  }

  try {
    new URL(originalUrl);
  } catch (err) {
    return res.status(400).json({ error: "URL inválida" });
  }

  try {
    let url = await Url.findOne({ originalUrl });

    if (url) {
      return res.status(200).json(url);
    }

    url = new Url({ originalUrl });
    await url.save();

    res.status(201).json(url);
  } catch (error) {
    console.error("Erro ao encurtar URL:", error);
    res.status(500).json({ error: "Erro interno do servidor" });
  }
};

const redirectUrl = async (req, res) => {
  const { code } = req.params;

  try {
    const url = await Url.findOne({ shortCode: code });

    if (!url) {
      return res.status(404).json({ error: "URL não encontrada" });
    }

    url.clicks++;
    await url.save();

    res.redirect(url.originalUrl);
  } catch (error) {
    console.error("Erro ao redirecionar:", error);
    res.status(500).json({ error: "Erro interno do servidor" });
  }
};

module.exports = {
  shortenUrl,
  redirectUrl,
};
