const mongoose = require('mongoose');

// Matches your server file's DB logic
const MONGO = 'mongodb://127.0.0.1:27017/cloudos'; 

mongoose.connect(MONGO)
  .then(async () => {
    console.log('Connected to MongoDB.');
    
    // Use loose schema mapping to insert directly into the 'games' collection
    const GameSchema = new mongoose.Schema({}, { strict: false });
    const Game = mongoose.model('Game', GameSchema, 'games');

    const snowRider = {
      title: "Snow Rider 3D",
      name: "snow-rider-3d",
      icon: "/games/snow-rider-3d/TemplateData/favicon.ico", // Using the built-in Unity icon for now
      launchUrl: "/games/snow-rider-3d/index.html",
      category: "Action",
      isCustom: true
    };

    // Prevent duplicates by checking if it already exists
    const exists = await Game.findOne({ name: "snow-rider-3d" });
    if (!exists) {
      await Game.create(snowRider);
      console.log('Successfully registered Snow Rider 3D in the database!');
    } else {
      console.log('Game already exists in database.');
    }

    process.exit(0);
  })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });