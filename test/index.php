<?php
require_once __DIR__ . '/../vendor/autoload.php';
\JarirAhmed\UniversalSpa\SpaEngine::start();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Home - Universal SPA Test</title>
    <meta name="description" content="Homepage of the Universal SPA demo">
    <meta property="og:title" content="Universal SPA - Home">
    <!-- Layout style — this persists across navigations (never removed) -->
    <style data-spa-layout-style>
        body { font-family: 'Segoe UI', sans-serif; background: #f0f4f8; padding: 20px; margin: 0; }
        nav a { margin-right: 15px; text-decoration: none; color: #0056b3; font-weight: bold; transition: color 0.2s; }
        nav a:hover { color: #003d82; }
        nav a.active { color: #d9534f; text-decoration: underline; }
        h2 { margin-top: 0; }
    </style>
    <!-- Page-specific style — this gets swapped on navigation -->
    <style>
        main { background: white; padding: 20px; margin-top: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        .home-highlight { color: #4f46e5; font-weight: bold; }
    </style>
</head>
<body>
    <h2>Universal SPA Testing Sandbox</h2>
    <nav>
        <a href="index.php" data-spa>Home</a>
        <a href="about.php" data-spa>About Us</a>
    </nav>
    
    <main data-spa-content>
        <h1>Welcome to the Homepage</h1>
        <p>Notice that clicking the links updates the time below <span class="home-highlight">without refreshing the whole page</span>.</p>
        <p><strong>Server Time:</strong> <?php echo date('Y-m-d H:i:s'); ?></p>
        <p id="script-test">Script status: NOT executed</p>
        <!-- This inline script should execute on SPA navigation thanks to the fix -->
        <script>
            document.getElementById('script-test').textContent = 'Script status: EXECUTED ✓';
            document.getElementById('script-test').style.color = '#16a34a';
        </script>
    </main>

    <script src="../resources/js/jarir-spa.js"></script>
    <script data-spa-layout-script>
        // Layout script — runs once, never re-executed on navigation
        window.spaApp = new JarirSpa({
            mode: 'json',
            progressBar: true,
            transition: true,
            transitionDuration: 200,
            progressBarColor: 'linear-gradient(90deg, #4f46e5, #06b6d4)'
        });
    </script>
</body>
</html>
