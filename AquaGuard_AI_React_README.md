<div align="center">
  <img src="frontend/public/favicon.svg" alt="AquaGuard AI icon" width="64" height="64" />
  <h1>AquaGuard AI</h1>
  <p><strong>Water quality screening & pipeline flow monitoring</strong></p>
  <p>A student-built project exploring how IoT, machine learning and fuzzy logic can help make water monitoring easier to understand.</p>

  <p>
    <img src="https://img.shields.io/badge/Frontend-React%2019-149ECA?logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Build-Vite-646CFF?logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/Language-Python%203.12-3776AB?logo=python&logoColor=white" alt="Python 3.12" />
    <img src="https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white" alt="Vercel compatible" />
  </p>
</div>

---

## A quick look

AquaGuard AI brings a few useful water-monitoring ideas into one web application. It lets you enter or send sensor readings, review basic water-quality indicators, compare pipeline flow and view the results on a simple dashboard.

The project is built as a learning prototype. It is designed to demonstrate the workflow from sensor readings to data analysis—not to replace laboratory testing or professional leak inspections.

| Water readings | AI-assisted screening | Pipeline checks |
|:--:|:--:|:--:|
| pH · Turbidity · Temperature | Random Forest · Fuzzy rules | Inlet flow · Outlet flow |

## What you can try

| Section | What it does |
|---|---|
| **Overview** | Shows the latest example reading, key values and recent trends. |
| **Water quality** | Enter pH, turbidity and temperature values, then run the screening analysis. |
| **Pipeline flow** | Compare upstream and downstream flow readings to flag an unusual imbalance. |
| **Readings** | Review the available readings and export them as a CSV file. |
| **About this project** | Read the project notes and important limitations. |

You can also try the built-in **Typical example**, **Quality warning** and **Flow imbalance** scenarios without connecting an ESP32.

## How it works

```mermaid
flowchart TD
    A[Manual input or ESP32] --> B[FastAPI endpoints]
    B --> C[Python analysis]
    C --> D[Random Forest screening]
    C --> E[Fuzzy-rule assessment]
    C --> F[Flow imbalance detection]
    D --> G[Analysis response]
    E --> G
    F --> G
    G --> H[React dashboard]
```

### The analysis, in plain language

- **Random Forest:** estimates a screening-risk score from pH and turbidity. The built-in model is trained on generated example data.
- **Fuzzy logic:** combines simple pH and turbidity rules into a low, moderate or high indicator. It is useful here because readings do not always fit neatly into one category.
- **Flow analysis:** compares inlet and outlet readings and uses an Isolation Forest model together with a simple imbalance rule to flag unusual differences.

These outputs are advisory indicators. They are not calibrated probabilities of illness, contamination or a confirmed leak.

## Technology used

| Part | Tools |
|---|---|
| Web interface | React 19, Vite, Recharts, Lucide React |
| API | Python, FastAPI, Pydantic |
| Data analysis | Pandas, NumPy |
| Machine learning | Scikit-learn — Random Forest and Isolation Forest |
| Soft computing | Scikit-Fuzzy — fuzzy inference rules |
| IoT prototype | ESP32, Wokwi, HTTP JSON telemetry |
| Optional reading storage | Upstash Redis REST API |

## Run it on your computer

### Requirements

- Python **3.12**
- Node.js **22** and npm
- Git (optional, but useful for version control)

### 1. Get the project

```bash
git clone <your-repository-url>
cd <repository-folder>
```

Or download the repository as a ZIP and open the extracted folder in your terminal.

### 2. Create a Python environment

**Windows**

```powershell
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

**macOS / Linux**

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. Install and build the React app

From the project root:

```bash
cd frontend
npm install
npm run build
cd ..
```

### 4. Start AquaGuard AI

```bash
uvicorn app:app --reload
```

Open **http://127.0.0.1:8000** in your browser.

### Frontend development mode

When working on the React interface, run the API and Vite in two terminals.

Terminal 1 — from the project root:

```bash
uvicorn app:app --reload
```

Terminal 2:

```bash
cd frontend
npm run dev
```

Then open **http://localhost:5173**. Vite forwards `/api` requests to the FastAPI server on port `8000`.

## Try it with Wokwi and an ESP32

The starter circuit and sketch are in the `wokwi/` folder.

1. Open [Wokwi](https://wokwi.com/) and create an ESP32 project.
2. Copy the contents of `wokwi/diagram.json` into the diagram editor.
3. Copy `wokwi/sketch.ino` into the code editor and add the libraries listed in `wokwi/libraries.txt` if Wokwi asks for them.
4. In the sketch, replace `API_URL` with your deployed address followed by `/api/telemetry`.
5. Start the simulation and check the serial monitor for the HTTP response.

The potentiometers in the circuit act as adjustable example inputs for pH, turbidity and the two flow readings. The DS18B20 provides a simulated temperature value. These are **not calibrated water-quality instruments**.

The Vercel version uses an HTTP request for each reading. It does not keep a permanent MQTT subscription running inside a serverless function. The separate `aquaguard/mqtt_client.py` file is available for local MQTT experiments.

## API endpoints

Once the application is running, FastAPI also provides interactive API documentation at **http://127.0.0.1:8000/docs**.

| Method | Endpoint | Purpose |
|:--:|---|---|
| `GET` | `/api/health` | Check whether the API is responding and whether storage is configured. |
| `GET` | `/api/history` | Get saved readings, or generated demo history when no saved history is available. |
| `POST` | `/api/analyze` | Analyse one set of sensor readings. |
| `POST` | `/api/leakage` | Analyse a sequence of paired flow readings. |
| `POST` | `/api/telemetry` | Receive a reading from an ESP32 or another device. |
| `GET` | `/docs` | Open FastAPI's interactive API documentation. |

### Example telemetry request

```bash
curl -X POST "http://127.0.0.1:8000/api/telemetry" \
  -H "Content-Type: application/json" \
  -d '{
    "device_id": "AQUAGUARD-WOKWI-01",
    "ph": 7.2,
    "turbidity_ntu": 0.8,
    "temperature_c": 24.5,
    "inlet_flow_lpm": 5.4,
    "outlet_flow_lpm": 5.2
  }'
```

If `AQUAGUARD_DEVICE_TOKEN` is configured, include it in the `X-Device-Token` request header as well.

## Deploy on Vercel

The repository includes a top-level FastAPI application in `app.py` and a build script that creates the React production files before deployment.

1. Push the **contents** of this folder to the root of a GitHub repository. `app.py` should be at the repository root—not inside an extra nested project folder.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Select **FastAPI** as the framework preset if it is not detected automatically.
4. Set the Root Directory to `./`.
5. Keep custom Build Command and Output Directory overrides empty so the build settings in `pyproject.toml` can run.
6. Deploy and check the build log if the React build does not complete.

The Vercel build configuration runs `build_frontend.py`. That script installs the packages in `frontend/package.json` and runs `vite build`; FastAPI then serves the generated files from `frontend/dist`.

After deployment, these paths are useful:

- `/` — React dashboard
- `/api/health` — API status
- `/api/history` — reading history
- `/api/analyze` — water indicator analysis
- `/api/telemetry` — device telemetry
- `/docs` — API documentation

See the [Vercel FastAPI guide](https://vercel.com/docs/frameworks/backend/fastapi) for the platform's current deployment details.

## Keep readings between visits (optional)

By default, the API can return generated demo history, but Vercel does not guarantee that data held only in a function's memory will persist between requests. To save device readings, configure an [Upstash Redis](https://upstash.com/) database.

Add these environment variables in **Vercel → Project → Settings → Environment Variables**:

| Variable | Description |
|---|---|
| `UPSTASH_REDIS_REST_URL` | Redis REST endpoint from Upstash. |
| `UPSTASH_REDIS_REST_TOKEN` | Redis REST access token. Keep this private. |
| `AQUAGUARD_DEVICE_TOKEN` | Optional token used to protect incoming device telemetry. |

If you set `AQUAGUARD_DEVICE_TOKEN`, enter the same value in the `DEVICE_TOKEN` constant in `wokwi/sketch.ino`. Never commit real tokens or credentials to GitHub. Redeploy after changing Vercel environment variables.

The current implementation keeps up to the latest **200 readings** in Redis.

## Project files

```text
AquaGuard_AI/
├── app.py                         # FastAPI application and API routes
├── build_frontend.py              # Builds the React app for deployment
├── pyproject.toml                 # Vercel build configuration
├── requirements.txt               # Python dependencies
├── aquaguard/
│   ├── engine.py                  # ML, fuzzy logic and flow analysis
│   └── mqtt_client.py             # Local MQTT subscriber example
├── frontend/
│   ├── package.json
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── main.jsx
│       └── styles.css
├── data/
│   └── sample_sensor_data.csv
├── notebooks/
│   └── AquaGuard_Colab_Training.ipynb
├── tests/
│   ├── test_api.py
│   └── test_engine.py
└── wokwi/
    ├── diagram.json
    ├── libraries.txt
    └── sketch.ino
```

## Run the tests

With the Python environment activated:

```bash
pip install pytest httpx
python -m pytest
```

## A few important limitations

This section is important: the application is a student prototype, not a certified water-testing or leak-detection product.

- **Water safety:** pH and turbidity alone cannot show whether water is safe to drink. They do not detect all pathogens, heavy metals, pesticides or other contaminants. Use an accredited laboratory for drinking-water decisions.
- **Model training:** the API's built-in Random Forest is trained on synthetic examples made from illustrative rules. Its score is not a validated health probability. The Colab notebook shows a separate experiment with a labelled CSV; that exported model is not automatically loaded by the API.
- **Fuzzy rules:** the membership functions and rules are included to demonstrate fuzzy inference. They need proper calibration and validation before practical use.
- **Leak checks:** a difference between inlet and outlet flow is only a possible imbalance. Use calibrated, synchronised meters and account for branches, tanks, pressure changes and normal water use before investigating a leak.
- **Wokwi readings:** the potentiometers simulate sensor values. A physical build needs suitable sensors, calibration, electrical protection and a weatherproof enclosure.
- **Telemetry history:** persistent history requires the optional Redis configuration described above.

## Ideas for the next version

- Test the model with a properly labelled and independently evaluated water-quality dataset.
- Add more sensor inputs, such as conductivity or residual chlorine, when reliable hardware and suitable data are available.
- Add time-window analysis to reduce false pipeline alerts.
- Add sensor calibration checks and device health information.
- Add user accounts and separate histories for multiple devices.
- Add a live hardware demo and screenshots to this README after testing with real or simulated devices.

---

<div align="center">
  <p><strong>Every drop has a story. AquaGuard helps you understand the readings.</strong></p>
  <sub>Made as a student project to learn by building, testing and improving.</sub>
</div>
