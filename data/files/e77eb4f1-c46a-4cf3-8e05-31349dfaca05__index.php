<?php
/* ======================
   DATABASE CONNECTION
====================== */
$host = "localhost";
$dbname = "twin_cities";
$username = "root";
$password = "";

try {
    $pdo = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8", $username, $password);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die("Database connection failed: " . $e->getMessage());
}

/* ======================
   POI DETAIL PAGE
====================== */
if (isset($_GET['id']) && is_numeric($_GET['id'])) {

    $poi_id = (int) $_GET['id'];

    $stmt = $pdo->prepare("
        SELECT p.*, c.name AS city_name 
        FROM place_of_interest p
        JOIN city c ON p.city_id = c.city_id
        WHERE p.place_id = ?
    ");
    $stmt->execute([$poi_id]);
    $poi = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$poi) die("Place not found.");

    $photoStmt = $pdo->prepare("SELECT photo_url FROM photo WHERE poi_id = ?");
    $photoStmt->execute([$poi_id]);
    $photos = $photoStmt->fetchAll(PDO::FETCH_ASSOC);
?>
####################################################
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?php echo htmlspecialchars($poi['name']); ?></title>
    
    <!-- Bootstrap CSS -->
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">

    <!-- Bootstrap Icons -->
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
</head>
<body>
<!-- container so content doesnt stretch full width and adapts to smaller screens -->
<div class="container my-4"> 

    <div class="mb-4">
        <!-- styled responsive button -->
        <a href="index.php" class="btn btn-secondary mb-3"><i class="bi bi-arrow-left"></i> Back to Maps</a> 
        <!-- consistent heading size -->
        <h1 class="display-5"><?php echo htmlspecialchars($poi['name']); ?></h1> 
    </div>

    <!--  -->
    <div class="row mb-4"> 
        <div class="col-12 col-md-6">
            <p><strong>City:</strong> <?php echo htmlspecialchars($poi['city_name']); ?></p>
        </div>
        <div class="col-12 col-md-6">
            <p><strong>Type:</strong> <?php echo htmlspecialchars($poi['type']); ?></p>
        </div>
        <div class="col-12 col-md-6">
            <p><strong>Address:</strong> <?php echo htmlspecialchars($poi['address']); ?></p>
        </div>
        <div class="col-12 col-md-6">
            <p><strong>Coordinates:</strong> <?php echo htmlspecialchars($poi['latitude']); ?>, <?php echo htmlspecialchars($poi['longitude']); ?></p>
        </div>
    </div>
    <h2>Photo Gallery</h2>
    <?php if (count($photos) > 0): ?>
    <div class="row g-3">
        <?php foreach ($photos as $photo): ?>
        <div class="col-12 col-sm-6 col-md-4 col-lg-3">
            <img src="<?php echo htmlspecialchars($photo['photo_url']); ?>" class="img-fluid rounded">
        </div>
    <?php endforeach; ?>
    </div>
    <?php else: ?>
    <p>No photos available.</p>
    <?php endif; ?>
</div>
</body>
</html>
<?php
exit();
}
################################################
/* ======================
   MAP + WEATHER PAGE
====================== */
$key = "f86a01fb9b1d3eee9647afd5a33815f7";
$location = "Swindon,uk";
$twin = "Salzgitter,de";

$xml_uk = simplexml_load_file("https://api.openweathermap.org/data/2.5/forecast?q={$location}&mode=xml&units=metric&appid={$key}");
$xml_twin = simplexml_load_file("https://api.openweathermap.org/data/2.5/forecast?q={$twin}&mode=xml&units=metric&appid={$key}");

if (!$xml_uk) {
    die("Weather service unavailable.");
}

$stmt1 = $pdo->prepare("SELECT * FROM place_of_interest WHERE city_id = 1");
$stmt1->execute();
$swindonPOIs = $stmt1->fetchAll(PDO::FETCH_ASSOC);

$stmt2 = $pdo->prepare("SELECT * FROM place_of_interest WHERE city_id = 2");
$stmt2->execute();
$salzgitterPOIs = $stmt2->fetchAll(PDO::FETCH_ASSOC);

/* ======================
   WEATHER FUNCTIONS
====================== */
function getData($xml){
    return [
        "name" => htmlspecialchars($xml->location->name),
        "cloud" => htmlspecialchars($xml->forecast->time[0]->clouds['value']),
        "temp" => htmlspecialchars($xml->forecast->time[0]->temperature['value']),
        "windDirection" => htmlspecialchars($xml->forecast->time[0]->windDirection["name"]),
        "windSpeed" => htmlspecialchars($xml->forecast->time[0]->windSpeed["mps"]),
        "humidity" => htmlspecialchars($xml->forecast->time[0]->humidity["value"]),
        "pressure" => htmlspecialchars($xml->forecast->time[0]->pressure["value"]),
        "sunrise" => htmlspecialchars($xml->sun["rise"]),
        "sunset" => htmlspecialchars($xml->sun["set"]),
        "icon" => (string)$xml->forecast->time[0]->symbol['var']
    ];
}

function getForecast($xml){
    $forecasts = [];
    foreach ($xml->forecast->time as $period) {
        $from = (string)$period['from']; 
        $date = substr($from, 0, 10); 
        $forecasts[$date][] = $period;
    }
    return $forecasts;
}

function displayForecast($forecast){
    echo '<div class="table-responsive">';
    echo '<table class="table table-striped table-hover text-center">';
    echo '<thead class="table-light"><tr><th>Date</th><th>Temp (&deg;C)</th><th>Condition</th><th>Icon</th></tr></thead><tbody>';    foreach ($forecast as $date => $periods) {
        foreach ($periods as $p) {
            if (strpos((string)$p['from'], '12:00:00') !== false) {
                echo "<tr>
                        <td>$date</td>
                        <td>{$p->temperature['value']}</td>
                        <td>{$p->symbol['name']}</td>
                        <td><img src='https://openweathermap.org/img/wn/{$p->symbol['var']}.png' class='img-fluid'></td>
                </tr>";
            }   
        }
    }
    echo '</tbody></table></div>';
}

$data = getData($xml_uk);
$twin_data = getData($xml_twin);
$forecast_uk = getForecast($xml_uk);
$forecast_twin = getForecast($xml_twin);
?>

<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Twin Cities Maps & Weather</title>
    <link rel="stylesheet" href="https://unpkg.com/leaflet/dist/leaflet.css"/>
    
    <!-- Bootstrap CSS -->
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
    
    <!-- Boostrap JS -->
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/js/bootstrap.bundle.min.js"></script>

    <!-- Bootstrap Icons -->
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
</head>
<body>
<div class="container my-4">
    <nav class="navbar navbar-expand-lg navbar-dark bg-dark mb-4">
        <div class="container">
            <a class="navbar-brand" href="index.php">
            <i class="bi bi-cloud-drizzle"></i> Twin Cities
            </a>

            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav">
            <span class="navbar-toggler-icon"></span>
            </button>

            <div class="collapse navbar-collapse" id="navbarNav">
            <ul class="navbar-nav ms-auto">
                <li class="nav-item">
                <a class="nav-link" href="#maps">Maps</a>
                </li>
                <li class="nav-item">
                <a class="nav-link" href="#weather">Weather</a>
                </li>
            </ul>
            </div>
        </div>
    </nav>

    <div class="row mb-4" id="maps">
        <div class="col-12 col-md-6 mb-3">
            <h2>Swindon Map</h2>
            <div id="map1" class="map w-100" style="height:60vh"></div>
        </div>
        <div class="col-12 col-md-6 mb-3">
            <h2>Salzgitter Map</h2>
            <div id="map2" class="map w-100" style="height:60vh"></div>
        </div>
    </div>

    <div class="row g-4" id="weather">

        <!-- Swindon Weather -->
        <div class="col-12 col-lg-6">
            <div class="card shadow-sm h-100">
                <div class="card-body">

                    <h2 class="card-title mb-4">
                        <?php echo $data['name']; ?>
                        <span class="text-muted fs-5">Current Weather</span>
                    </h2>

                    <!-- Top Section: Temp + Icon -->
                    <div class="row align-items-center text-center mb-4">
                        <div class="col-6">
                            <h1 class="display-4 fw-bold">
                                <?php echo $data['temp']; ?>°C
                            </h1>
                            <p class="text-muted mb-0">
                                <?php echo $data['cloud']; ?>
                            </p>
                        </div>
                        <div class="col-6">
                            <img 
                                src="https://openweathermap.org/img/wn/<?php echo $data['icon']; ?>@2x.png" 
                                class="img-fluid"
                                alt="Weather icon showing <?php echo $data['cloud']; ?>"
                                style="max-width:100px;"
                            >
                        </div>
                    </div>

                    <!-- Weather Details Grid -->
                    <div class="row text-center gy-3 mb-4">

                        <div class="col-6">
                            <i class="bi bi-wind fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo $data['windSpeed']; ?> m/s</p>
                            <small class="text-muted">Wind (<?php echo $data['windDirection']; ?>)</small>
                        </div>

                        <div class="col-6">
                            <i class="bi bi-droplet fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo $data['humidity']; ?>%</p>
                            <small class="text-muted">Humidity</small>
                        </div>

                        <div class="col-6">
                            <i class="bi bi-speedometer2 fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo $data['pressure']; ?> hPa</p>
                            <small class="text-muted">Pressure</small>
                        </div>

                        <div class="col-6">
                            <i class="bi bi-sunrise fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo substr($data['sunrise'],11); ?></p>
                            <small class="text-muted">Sunrise</small>
                        </div>

                        <div class="col-12">
                            <i class="bi bi-sunset fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo substr($data['sunset'],11); ?></p>
                            <small class="text-muted">Sunset</small>
                        </div>

                    </div>

                    <h4 class="mb-3">5-Day Forecast</h4>
                    <?php displayForecast($forecast_uk); ?>

                </div>
            </div>
        </div>


        <!-- Salzgitter Weather -->
        <div class="col-12 col-lg-6">
            <div class="card shadow-sm h-100">
                <div class="card-body">

                    <h2 class="card-title mb-4">
                        <?php echo $twin_data['name']; ?>
                        <span class="text-muted fs-5">Current Weather</span>
                    </h2>

                    <div class="row align-items-center text-center mb-4">
                        <div class="col-6">
                            <h1 class="display-4 fw-bold">
                                <?php echo $twin_data['temp']; ?>°C
                            </h1>
                            <p class="text-muted mb-0">
                                <?php echo $twin_data['cloud']; ?>
                            </p>
                        </div>
                        <div class="col-6">
                            <img 
                                src="https://openweathermap.org/img/wn/<?php echo $twin_data['icon']; ?>@2x.png" 
                                class="img-fluid"
                                alt="Weather icon showing <?php echo $twin_data['cloud']; ?>"
                                style="max-width:100px;"
                            >
                        </div>
                    </div>

                    <div class="row text-center gy-3 mb-4">

                        <div class="col-6">
                            <i class="bi bi-wind fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo $twin_data['windSpeed']; ?> m/s</p>
                            <small class="text-muted">Wind (<?php echo $twin_data['windDirection']; ?>)</small>
                        </div>

                        <div class="col-6">
                            <i class="bi bi-droplet fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo $twin_data['humidity']; ?>%</p>
                            <small class="text-muted">Humidity</small>
                        </div>

                        <div class="col-6">
                            <i class="bi bi-speedometer2 fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo $twin_data['pressure']; ?> hPa</p>
                            <small class="text-muted">Pressure</small>
                        </div>

                        <div class="col-6">
                            <i class="bi bi-sunrise fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo substr($twin_data['sunrise'],11); ?></p>
                            <small class="text-muted">Sunrise</small>
                        </div>

                        <div class="col-12">
                            <i class="bi bi-sunset fs-4"></i>
                            <p class="mb-0 fw-semibold"><?php echo substr($twin_data['sunset'],11); ?></p>
                            <small class="text-muted">Sunset</small>
                        </div>

                    </div>

                    <h4 class="mb-3">5-Day Forecast</h4>
                    <?php displayForecast($forecast_twin); ?>

                </div>
            </div>
        </div>
    </div>
    <footer class="text-center mt-5 text-muted">
        <small>Data from OpenWeather & OpenStreetMap</small>
    </footer>
</div>

    <script src="https://unpkg.com/leaflet/dist/leaflet.js"></script>
    <script>
    var swindonPOIs = <?php echo json_encode($swindonPOIs); ?>;
    var salzgitterPOIs = <?php echo json_encode($salzgitterPOIs); ?>;

    var map1 = L.map('map1').setView([51.5558, -1.7797], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map1);
    swindonPOIs.forEach(function(poi) {
        L.marker([poi.latitude, poi.longitude]).addTo(map1)
        .bindPopup("<b>" + poi.name + "</b><br><a href='index.php?id=" + poi.place_id + "'>View Details</a>");
    });

    var map2 = L.map('map2').setView([52.1500, 10.3333], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map2);
    salzgitterPOIs.forEach(function(poi) {
        L.marker([poi.latitude, poi.longitude]).addTo(map2)
        .bindPopup("<b>" + poi.name + "</b><br><a href='index.php?id=" + poi.place_id + "'>View Details</a>");
    });
    </script>
</div>
</body>
</html>