const express = require('express');
const { Client } = require('pg');
const app = express();
const port = 3000;

// PostgreSQL client setup
const client = new Client({
    connectionString: 'postgres://postgres:Lavanya@localhost:5432/tiny_link',
});

// Connect to PostgreSQL
client.connect()
    .then(() => console.log('Connected to PostgreSQL database'))
    .catch((err) => console.error('Connection error', err.stack));

app.use(express.json());  // To parse JSON request bodies

// Health check route (should be defined first to avoid route conflicts)
app.get('/healthz', (req, res) => {
    console.log("Health check route hit");  // Log when the health check route is hit
    res.status(200).json({ ok: true, version: '1.0' });
});

// Home route
app.get('/', (req, res) => {
    res.send('Welcome to TinyLink!');
});

// Helper function to generate a unique short code
async function generateUniqueShortCode() {
    let short_code = Math.random().toString(36).substring(2, 8); // Simple random code

    // Check if the generated short code already exists in the database
    const result = await client.query('SELECT * FROM links WHERE short_code = $1', [short_code]);
    if (result.rows.length > 0) {
        // If the short code already exists, try generating a new one
        return generateUniqueShortCode();
    }

    return short_code;
}

// Shorten URL route
app.post('/shorten', async (req, res) => {
    const { target_url } = req.body;

    // Check if target_url is provided
    if (!target_url) {
        return res.status(400).send({ error: 'Target URL is required' });
    }

    // Generate a unique short code
    const short_code = await generateUniqueShortCode();

    try {
        // Insert the new short link into the database
        await client.query('INSERT INTO links (short_code, target_url) VALUES ($1, $2)', [short_code, target_url]);
        res.status(201).send({ short_code, target_url });
    } catch (err) {
        console.error('Error creating short URL:', err);
        res.status(500).send({ error: 'Error creating short URL' });
    }
});

// Redirect route
app.get('/:code', async (req, res) => {
    const { code } = req.params;

    try {
        // Look up the link in the database
        const result = await client.query('SELECT * FROM links WHERE short_code = $1', [code]);

        // If no link is found, send a 404 status with a custom message
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Link not found' });
        }

        // If the link is found, redirect to the target URL
        const link = result.rows[0];

        // Update total clicks and last clicked time
        await client.query('UPDATE links SET total_clicks = total_clicks + 1, last_clicked = NOW() WHERE short_code = $1', [code]);

        // Redirect the user to the original URL
        res.redirect(link.target_url);
    } catch (err) {
        res.status(500).json({ error: 'Error processing redirect' });
    }
});

// Delete link route
app.delete('/:code', async (req, res) => {
    const { code } = req.params;

    try {
        const result = await client.query('DELETE FROM links WHERE short_code = $1 RETURNING *', [code]);

        if (result.rows.length === 0) {
            return res.status(404).send({ error: 'Link not found' });
        }

        res.status(200).send({ message: 'Link deleted successfully' });
    } catch (err) {
        console.error('Error deleting link:', err);
        res.status(500).send({ error: 'Error deleting link' });
    }
});

// Stats route for a short code
app.get('/stats/:code', async (req, res) => {
    const { code } = req.params;

    try {
        const result = await client.query('SELECT * FROM links WHERE short_code = $1', [code]);

        if (result.rows.length === 0) {
            return res.status(404).send({ error: 'Link not found' });
        }

        const link = result.rows[0];
        res.status(200).send(link);
    } catch (err) {
        console.error('Error fetching stats:', err);
        res.status(500).send({ error: 'Error fetching stats' });
    }
});

// Start the server
app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});
