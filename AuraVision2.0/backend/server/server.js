// backend/server/server.js

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const OpenAI = require('openai');
const axios = require('axios'); // n8n-ஐ இணைக்க இது தேவை

// Models
const User = require('./models/User');
const Face = require('./models/Face');

dotenv.config();
const app = express();

app.use(cors());
// போட்டோ அனுப்புவதால் லிமிட் அதிகம் தேவை (50mb)
app.use(express.json({ limit: '50mb' })); 
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.error("❌ MongoDB Error:", err));

// --- OPENAI SETUP ---
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY, // .env ஃபைலில் கீ இருக்க வேண்டும்
});

// --- LIVE DATA STORAGE (Temporary Memory) ---
// இதுதான் Guide-க்கும் Blind User-க்கும் பாலம்
let liveData = {
  image: null,
  location: null,
  aiResponse: null,
  updatedAt: null
};

// --- ROUTES ---

// 1. AUTH: Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { fullName, email, password, userType, deviceId } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: "User already exists" });

    const newUser = new User({ fullName, email, password, userType, deviceId });
    await newUser.save();
    res.status(201).json({ message: "User registered", user: newUser });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// 2. AUTH: Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.password !== password) return res.status(400).json({ message: "Invalid credentials" });

    res.json({ message: "Login successful", user });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// 3. AUTH: Change Password
app.post('/api/auth/change-password', async (req, res) => {
  try {
    const { userId, currentPassword, newPassword } = req.body;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.password !== currentPassword) return res.status(400).json({ message: "Current password is incorrect" });

    user.password = newPassword;
    await user.save();
    res.json({ message: "Password updated successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// 4. AUTH: Forgot Password
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "No account found with this email" });
    res.json({ message: `Password reset link sent to ${email}` });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// 5. USER: Get Profile
app.get('/api/user/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: "Error fetching user" });
  }
});

// 6. USER: Update Settings
app.put('/api/user/:id/settings', async (req, res) => {
  try {
    const { settings } = req.body; 
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { settings: settings } },
      { new: true }
    );
    res.json({ message: "Settings updated", user });
  } catch (error) {
    res.status(500).json({ message: "Error updating settings" });
  }
});

// 7. FACES: Add New Person
app.post('/api/faces/add', async (req, res) => {
  try {
    const { userId, name, imageUrl } = req.body;
    const newFace = new Face({ userId, name, imageUrl });
    await newFace.save();
    res.status(201).json({ message: "Person added successfully", face: newFace });
  } catch (error) {
    res.status(500).json({ message: "Error adding person" });
  }
});

// 8. FACES: Get All People
app.get('/api/faces/:userId', async (req, res) => {
  try {
    const faces = await Face.find({ userId: req.params.userId }).sort({ createdAt: -1 });
    res.json(faces);
  } catch (error) {
    res.status(500).json({ message: "Error fetching faces" });
  }
});

// 9. DEVICE: Update Live Data (Blind User sends this automatically)
app.post('/api/device/update', async (req, res) => {
  try {
    const { image, location } = req.body;
    if (image) liveData.image = image;
    if (location) liveData.location = location;
    liveData.updatedAt = new Date();
    res.json({ status: 'success' });
  } catch (error) {
    console.error("Update Error:", error);
    res.status(500).json({ error: error.message });
  }
});

// 10. DEVICE: Get Live Data (Guide receives this)
app.get('/api/device/live', (req, res) => {
  res.json(liveData);
});

// 11. AI: Chat (Guide talks to AI)
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message } = req.body;
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [{ role: "user", content: message }],
    });
    res.json({ reply: response.choices[0].message.content });
  } catch (error) {
    console.error("Chat Error:", error);
    res.status(500).json({ message: "AI Error", error: error.message });
  }
});

// 12. AI: Describe Image (Blind User asks questions)
app.post('/api/ai/describe', async (req, res) => {
  try {
    const { imageBase64, prompt } = req.body;

    // --- OPTION A: OpenAI Direct (Current Setup) ---
    // OpenAI needs "data:image/jpeg;base64,..." format
    const imageContent = imageBase64.startsWith('data:') 
        ? imageBase64 
        : `data:image/jpeg;base64,${imageBase64}`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o", 
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt || "Describe this scene in Tanglish (Tamil mixed English) for a visually impaired person." },
            {
              type: "image_url",
              image_url: {
                url: imageContent,
              },
            },
          ],
        },
      ],
      max_tokens: 150,
    });

    const aiText = response.choices[0].message.content;
    liveData.aiResponse = aiText; // Guide-க்கும் தெரியும்படி சேவ் பண்றோம்
    
    res.json({ description: aiText });

    /* // --- OPTION B: n8n Automation (Future) ---
    // n8n பயன்படுத்த விரும்பினால், மேலே உள்ள OpenAI கோடை கமெண்ட் செய்துவிட்டு,
    // கீழே உள்ளதை அன்கமெண்ட் (Uncomment) செய்யவும்.
    
    const N8N_WEBHOOK_URL = "http://localhost:5678/webhook/analyze-image"; // உங்கள் n8n URL
    const n8nRes = await axios.post(N8N_WEBHOOK_URL, { 
      image: imageBase64,
      prompt: prompt 
    });
    res.json({ description: n8nRes.data.message });
    */

  } catch (error) {
    console.error("AI Vision Error:", error);
    res.status(500).json({ message: "AI Error. Check API Key/Quota." });
  }
});

// Start Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});