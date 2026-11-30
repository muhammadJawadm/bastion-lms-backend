require('dotenv').config();
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { getMessagingClient } = require('./src/config/firebase');

// initialise at boot so the logs say straight away whether push is configured
getMessagingClient();

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
});
