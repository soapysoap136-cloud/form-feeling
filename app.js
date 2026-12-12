
// =========================================
// THEME SYSTEM
// =========================================

const themeSelect = document.querySelector("#theme-select");

const availableThemes = [
    "graphite",
    "cobalt",
    "after-hours",
    "dusty-rose",
    "oxblood",
    "sage"
];

function applyTheme(theme) {

    if (!availableThemes.includes(theme)) {
        theme = "graphite";
    }

    document.documentElement.dataset.theme = theme;

    if (themeSelect) {
        themeSelect.value = theme;
    }

    try {
        localStorage.setItem("form-feeling-theme", theme);
    } catch (error) {
        console.warn("Theme preference could not be saved.");
    }
}

let savedTheme = "graphite";

try {
    savedTheme =
        localStorage.getItem("form-feeling-theme") || "graphite";
} catch (error) {
    console.warn("Theme preference could not be loaded.");
}

applyTheme(savedTheme);

if (themeSelect) {
    themeSelect.addEventListener("change", () => {
        applyTheme(themeSelect.value);
    });
}

const video = document.querySelector("#camera");
const scanButton = document.querySelector("#scan");
const cameraStatus = document.querySelector("#camera-status");
const saveStatus = document.querySelector("#save-status");

const sketchHost = document.querySelector("#sketch");

const amplitudeInput = document.querySelector("#amplitude");
const frequencyInput = document.querySelector("#frequency");
const turbulenceInput = document.querySelector("#turbulence");

const amplitudeValue = document.querySelector("#amplitude-value");
const frequencyValue = document.querySelector("#frequency-value");
const turbulenceValue = document.querySelector("#turbulence-value");

const pauseButton = document.querySelector("#pause");
const resetButton = document.querySelector("#reset");
const animationStatus = document.querySelector("#animation-status");

let saving = false;
let paused = false;
let sketch = null;

// Camera — permission is requested only after an explicit visitor action.

const cameraToggle = document.getElementById("camera-toggle");
const cameraFrame = document.querySelector(".camera-frame");
const liveIndicator = document.getElementById("live-indicator");
const cameraPlaceholder = document.getElementById("camera-placeholder-label");

let cameraStream = null;
let cameraState = "off";
let cameraRequest = 0;

function updateCameraState(state, message) {
    cameraState = state;
    const live = state === "live";
    const starting = state === "starting";

    cameraFrame.classList.toggle("camera-off", !live);
    cameraFrame.dataset.cameraState = state;
    cameraToggle.dataset.state = state;
    cameraToggle.setAttribute("aria-pressed", String(live));
    cameraToggle.textContent = live ? "Turn camera off" :
        starting ? "Cancel camera request" : "Enable camera";
    cameraStatus.textContent = message;
    cameraPlaceholder.textContent = starting ? "CONNECTING CAMERA" : "CAMERA INACTIVE";
    liveIndicator.textContent = live ? "● LIVE" : starting ? "◌ CONNECTING" : "○ OFFLINE";
    liveIndicator.classList.toggle("is-live", live);
    scanButton.disabled = !live || saving;
}

function stopCamera(message = "Camera inactive.") {
    // Invalidate pending requests so a late grant cannot turn the camera back on.
    ++cameraRequest;
    const stream = cameraStream || video.srcObject;
    cameraStream = null;
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
    video.pause();
    video.srcObject = null;
    updateCameraState("off", message);
}

async function startCamera() {
    if (cameraState !== "off") return;

    if (!navigator.mediaDevices?.getUserMedia) {
        updateCameraState("off", "Camera access requires a supported HTTPS browser.");
        return;
    }

    const request = ++cameraRequest;
    updateCameraState("starting", "Waiting for camera permission…");

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user" },
            audio: false
        });

        if (request !== cameraRequest) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }

        cameraStream = stream;
        video.srcObject = stream;

        stream.getVideoTracks().forEach(track => {
            track.addEventListener("ended", () => {
                if (cameraStream === stream) {
                    stopCamera("Camera disconnected. Enable it to try again.");
                }
            });
        });

        await video.play();

        if (request !== cameraRequest) return;
        updateCameraState("live", "Camera connected.");

    } catch (error) {
        if (request !== cameraRequest) return;

        const message = error.name === "NotAllowedError" ?
            "Camera permission denied. Check browser settings." :
            error.name === "NotFoundError" ?
            "No camera found. Connect a camera to try again." :
            "Camera unavailable. Check browser permissions.";
        stopCamera(message);
    }
}


// Slider values

function updateLabels() {
    amplitudeValue.textContent = amplitudeInput.value;
    frequencyValue.textContent =
        Number(frequencyInput.value).toFixed(3);
    turbulenceValue.textContent =
        Number(turbulenceInput.value).toFixed(2);
}

[amplitudeInput, frequencyInput, turbulenceInput].forEach(input => {
    input.addEventListener("input", updateLabels);
});

updateLabels();


// 3D frequency landscape

sketch = new p5((p) => {

    let rotationX = -0.85;
    let rotationY = 0.15;

    let zoom = 1;

    let dragging = false;
    let previousMouseX = 0;
    let previousMouseY = 0;

    let time = 0;
    let waveSeed = 12;
    let scanPulse = 0;
    let smoothShape = 0;
    let targetShape = 0;
    
    // Smooth landscape parameters

    let smoothAmplitude = Number(amplitudeInput.value);
    let smoothFrequency = Number(frequencyInput.value);
    let smoothTurbulence = Number(turbulenceInput.value);

    const transitionSpeed = 0.06;


    const surfaceWidth = 540;
    const surfaceDepth = 340;

    const columns = 75;
    const rows = 45;

    p.setup = () => {
        const canvas = p.createCanvas(
            sketchHost.clientWidth,
            sketchHost.clientHeight,
            p.WEBGL
        );

        canvas.parent(sketchHost);
        p.pixelDensity(1);
        p.frameRate(30);
        p.noFill();
    };


    // Mathematical wave function

    function getWave(x, z, t) {

        
        const amplitude = smoothAmplitude;
        const frequency = smoothFrequency;
        const turbulence = smoothTurbulence;


        const waveA = Math.sin(
            x * frequency + z * frequency * smoothShape * 0.7 + t
        );

        const waveB = Math.cos(
            z * frequency * (0.55 + smoothShape * 0.8) - t * 0.7
        );

        const waveC = Math.sin(
            (x + z) * frequency * 0.65 + t * 0.5
        );

        const noiseValue = p.noise(
            x * 0.009 + waveSeed,
            z * 0.009,
            t * 0.25
        );

        const organicVariation =
            (noiseValue - 0.5) * 2;

        const combined =
            waveA * 0.55 +
            waveB * 0.3 +
            waveC * 0.15;

        const organic =
            organicVariation * turbulence;

        return amplitude * (combined + organic) +
            scanPulse * 18 * Math.sin(x * 0.025);
    }


    // Draw the wireframe surface

    function drawLandscape() {

        const dx = surfaceWidth / columns;
        const dz = surfaceDepth / rows;

        p.strokeWeight(1);
        
        const accentColor = p.color(
            getComputedStyle(document.documentElement)
                .getPropertyValue("--accent").trim()
        );

        accentColor.setAlpha(190);

        p.stroke(accentColor);


        // Horizontal wave lines

        for (let row = 0; row <= rows; row++) {

            const z = -surfaceDepth / 2 + row * dz;

            p.beginShape(p.LINE_STRIP);

            for (let col = 0; col <= columns; col++) {

                const x = -surfaceWidth / 2 + col * dx;
                const y = getWave(x, z, time);

                p.vertex(x, y, z);
            }

            p.endShape();
        }


        // Vertical wave lines

        
        accentColor.setAlpha(130);
        p.stroke(accentColor);


        for (let col = 0; col <= columns; col++) {

            const x = -surfaceWidth / 2 + col * dx;

            p.beginShape(p.LINE_STRIP);

            for (let row = 0; row <= rows; row++) {

                const z = -surfaceDepth / 2 + row * dz;
                const y = getWave(x, z, time);

                p.vertex(x, y, z);
            }

            p.endShape();
        }
    }


    // Main rendering loop

    p.draw = () => {

        smoothShape = p.lerp(smoothShape, targetShape, transitionSpeed);

        // Gradually approach the target parameters

        smoothAmplitude = p.lerp(
            smoothAmplitude,
            Number(amplitudeInput.value),
            transitionSpeed
        );

        smoothFrequency = p.lerp(
            smoothFrequency,
            Number(frequencyInput.value),
            transitionSpeed
        );

        smoothTurbulence = p.lerp(
            smoothTurbulence,
            Number(turbulenceInput.value),
            transitionSpeed
        );

        
        const themeColors = getComputedStyle(
            document.documentElement
        );

        p.background(
            themeColors.getPropertyValue("--panel").trim()
        );


        if (!paused) {
            time += 0.018;
            scanPulse *= 0.96;
        }

        p.push();

        p.scale(zoom);

        p.rotateX(rotationX);
        p.rotateY(rotationY);

        p.translate(0, 0, 0);

        drawLandscape();

        p.pop();
    };


    // Mouse interaction: rotation

    p.mousePressed = () => {

        if (
            p.mouseX >= 0 &&
            p.mouseX <= p.width &&
            p.mouseY >= 0 &&
            p.mouseY <= p.height
        ) {
            dragging = true;
            previousMouseX = p.mouseX;
            previousMouseY = p.mouseY;
        }
    };


    p.mouseDragged = () => {

        if (!dragging) return;

        const deltaX = p.mouseX - previousMouseX;
        const deltaY = p.mouseY - previousMouseY;

        rotationY += deltaX * 0.008;
        rotationX += deltaY * 0.008;

        rotationX = p.constrain(
            rotationX,
            -Math.PI,
            Math.PI
        );

        previousMouseX = p.mouseX;
        previousMouseY = p.mouseY;
    };


    p.mouseReleased = () => {
        dragging = false;
    };


    // Mouse interaction: zoom

    p.mouseWheel = (event) => {

        if (
            p.mouseX < 0 ||
            p.mouseX > p.width ||
            p.mouseY < 0 ||
            p.mouseY > p.height
        ) {
            return;
        }

        zoom -= event.delta * 0.001;

        zoom = p.constrain(zoom, 0.55, 2.2);

        return false;
    };


    // Reset camera angle

    p.resetView = () => {
        rotationX = -0.85;
        rotationY = 0.15;
        zoom = 1;
    };


    // Generate a new variation after scanning

    p.newVariation = (shape = 0) => {
        targetShape = shape;
        // Preserve continuity between captured gestures.
        scanPulse = 0;
    };


    // Resize canvas

    p.windowResized = () => {

        const width = Math.max(
            sketchHost.clientWidth,
            280
        );

        const height = Math.max(
            sketchHost.clientHeight,
            280
        );

        p.resizeCanvas(width, height);
    };

});


// Pause and resume

pauseButton.addEventListener("click", () => {

    paused = !paused;

    pauseButton.textContent = paused
        ? "Resume animation"
        : "Pause animation";

    animationStatus.textContent = paused
        ? "ANIMATION PAUSED"
        : "ANIMATION ACTIVE";
});


// Reset parameters and viewing angle

resetButton.addEventListener("click", () => {

    amplitudeInput.value = 42;
    frequencyInput.value = 0.018;
    turbulenceInput.value = 0.35;

    updateLabels();

    paused = false;

    pauseButton.textContent = "Pause animation";
    animationStatus.textContent = "ANIMATION ACTIVE";

    sketch.resetView();
    sketch.newVariation(0);
});


function analyzeImage(frame) {

    const sample = document.createElement("canvas");

    sample.width = 240;
    sample.height = 180;

    const ctx = sample.getContext("2d");

    // Analyze the central region of the camera image.
    ctx.drawImage(
        frame,
        frame.width * 0.2,
        frame.height * 0.2,
        frame.width * 0.6,
        frame.height * 0.6,
        0, 0, 240, 180
    );

    const pixels = ctx.getImageData(
        0, 0, 240, 180
    ).data;

    const width = 240;
    const height = 180;
    const total = width * height;

    const gray = new Float32Array(total);

    let brightness = 0;

    for (let i = 0; i < total; i++) {

        const index = i * 4;

        gray[i] =
            pixels[index] * 0.299 +
            pixels[index + 1] * 0.587 +
            pixels[index + 2] * 0.114;

        brightness += gray[i];
    }

    brightness /= total;

    // Local background estimation reduces broad lighting gradients.
    const stride = width + 1;
    const integral = new Float64Array(stride * (height + 1));
    for (let y = 0; y < height; y++) {
        let sum = 0;
        for (let x = 0; x < width; x++) {
            sum += gray[y * width + x];
            integral[(y + 1) * stride + x + 1] =
                integral[y * stride + x + 1] + sum;
        }
    }

    const ink = new Uint8Array(total);

    let darkPixels = 0;
    let edges = 0;
    let interiorPixels = 0;

    for (let i = 0; i < total; i++) {
        const x = i % width, y = Math.floor(i / width);
        const x0 = Math.max(0, x - 12), x1 = Math.min(width, x + 13);
        const y0 = Math.max(0, y - 12), y1 = Math.min(height, y + 13);
        const localMean = (integral[y1 * stride + x1] - integral[y0 * stride + x1]
            - integral[y1 * stride + x0] + integral[y0 * stride + x0]) /
            ((x1 - x0) * (y1 - y0));
        ink[i] = gray[i] < localMean - 22 ? 1 : 0;
        darkPixels += ink[i];
    }

    for (let y = 1; y < height - 1; y++) {

        for (let x = 1; x < width - 1; x++) {

            const i = y * width + x;

            if (!ink[i]) continue;

            const neighbors =
                ink[i - 1] +
                ink[i + 1] +
                ink[i - width] +
                ink[i + width];

            if (neighbors < 4) edges++;
            else interiorPixels++;
        }
    }

    const clamp = value =>
        Math.max(0, Math.min(1, value));

    const density = clamp(
        darkPixels / total * 4
    );

    const thickness = clamp(
        interiorPixels / Math.max(darkPixels, 1)
    );

    const irregularity = clamp(
        edges / Math.max(darkPixels, 1)
    );

    return {
        detected: darkPixels >= 30,
        density,
        thickness,
        irregularity,
        brightness: brightness / 255
    };
}

function generateInterpretation(analysis) {

    const { density, thickness, irregularity } = analysis;

    let title;
    let densityText;
    let thicknessText;
    let irregularityText;

    // Combine density, stroke weight and edge character.
    const band = v => v < 0.3 ? 0 : v < 0.65 ? 1 : 2;
    const fields = ["Intervals", "Rhythms", "Accumulations"];
    const textures = [
        ["of quiet traces", "of delicate motion", "of fractured lines"],
        ["of continuous contours", "of shifting contours", "of interrupted contours"],
        ["of weighted forms", "of rising forms", "of restless forms"]
    ];
    title = fields[band(density)] + " " +
        textures[band(thickness)][band(irregularity)] + ".";

    // Interpret density.

    if (density > 0.65) {
        densityText =
            "Gestures accumulate into a compressed field of repetition.";
    } else if (density > 0.3) {
        densityText =
            "Marks and intervals establish a measured visual rhythm.";
    } else {
        densityText =
            "Open spaces allow individual gestures to exist in isolation.";
    }

    // Interpret thickness.

    if (thickness > 0.65) {
        thicknessText =
            "The weight of the strokes translates into pronounced elevations.";
    } else if (thickness > 0.3) {
        thicknessText =
            "Moderate elevations give the landscape a sense of dimension.";
    } else {
        thicknessText =
            "Delicate traces emerge as subtle fluctuations in the surface.";
    }

    // Interpret edge complexity.

    if (irregularity > 0.65) {
        irregularityText =
            "Irregular disturbances interrupt the continuity of the form.";
    } else if (irregularity > 0.3) {
        irregularityText =
            "Small variations introduce movement into the composition.";
    } else {
        irregularityText =
            "A quiet continuity holds the landscape together.";
    }

    document.getElementById("emotion-title").textContent =
        title;

    document.getElementById("poetic-caption").textContent =
        densityText + " " +
        thicknessText + " " +
        irregularityText;

    document.getElementById("analysis-status").textContent =
        "ANALYSIS COMPLETE";

    // Display the numerical analysis.

    function updateMetric(name, value) {

        const percentage = Math.round(value * 100);

        document.getElementById(name + "-score").textContent =
            percentage + "%";

        document.getElementById(name + "-bar").style.width =
            percentage + "%";
    }

    updateMetric("density", density);
    updateMetric("thickness", thickness);
    updateMetric("irregularity", irregularity);
}

function applyAnalysis(analysis) {

    function mapToSlider(input, value) {

        const min = Number(input.min);
        const max = Number(input.max);

        input.value = min + value * (max - min);
    }

    mapToSlider(
        amplitudeInput,
        analysis.thickness
    );

    mapToSlider(
        frequencyInput,
        analysis.density
    );

    mapToSlider(
        turbulenceInput,
        analysis.irregularity
    );

    updateLabels();

    sketch.newVariation(analysis.density - analysis.irregularity * 0.5);


}
// Capture webcam frame


async function captureFrame() {

    if (
        scanButton.disabled ||
        saving ||
        !video.videoWidth
    ) {
        return;
    }

    saving = true;
    scanButton.disabled = true;

    saveStatus.textContent = "Analyzing gesture...";

    try {

        const frame = document.createElement("canvas");

        frame.width = video.videoWidth;
        frame.height = video.videoHeight;

        const context = frame.getContext("2d");

        if (!context) {
            throw new Error("Unable to process camera frame.");
        }

        context.drawImage(
            video,
            0,
            0,
            frame.width,
            frame.height
        );

        const analysis = analyzeImage(frame);

        if (!analysis.detected) {

            document.getElementById("analysis-status").textContent =
                "NO CLEAR MARKS";

            document.getElementById("emotion-title").textContent =
                "Awaiting a clearer gesture.";

            document.getElementById("poetic-caption").textContent =
                "Place dark handwriting on light paper in the center of the camera.";

            for (const name of ["density", "thickness", "irregularity"]) {

                document.getElementById(name + "-score").textContent =
                    "—";

                document.getElementById(name + "-bar").style.width =
                    "0%";
            }

            saveStatus.textContent = "Please try another capture.";

            return;
        }

        applyAnalysis(analysis);
        generateInterpretation(analysis);

        saveStatus.textContent = "Gesture captured successfully.";

    } catch (error) {

        saveStatus.textContent =
            error instanceof Error
                ? error.message
                : "Something went wrong.";

    } finally {

        saving = false;
        scanButton.disabled = cameraState !== "live";
    }
}




// Scan button

scanButton.addEventListener("click", captureFrame);


// Spacebar shortcut

document.addEventListener("keydown", event => {

    if (event.code !== "Space" || event.repeat) {
        return;
    }

    const tag = document.activeElement?.tagName;

    if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "BUTTON" ||
        tag === "SELECT"
    ) {
        return;
    }

    if (scanButton.disabled) return;
    event.preventDefault();
    captureFrame();
});


// Start application


stopCamera();

cameraToggle.addEventListener("click", () => {

    if (cameraState !== "off") {
        stopCamera();
    } else {
        startCamera();
    }

});

window.addEventListener("pagehide", () => stopCamera());


// =========================================
// EXHIBITION MODE
// =========================================

const exhibitionButton =
    document.getElementById("exhibition-toggle");

function updateExhibitionMode(active) {

    document.body.classList.toggle(
        "exhibition-mode",
        active
    );

    exhibitionButton.textContent = active
        ? "Exit exhibition mode"
        : "Exhibition mode ↗";

    requestAnimationFrame(() => {
        window.dispatchEvent(new Event("resize"));
    });
}

if (exhibitionButton) {

    exhibitionButton.addEventListener("click", async () => {

        const active = document.body.classList.contains(
            "exhibition-mode"
        );

        updateExhibitionMode(!active);

        try {

            if (!active && !document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
            } else if (active && document.fullscreenElement) {
                await document.exitFullscreen();
            }

        } catch (error) {
            // Exhibition layout remains available
            // even if fullscreen is unsupported.
            console.warn("Fullscreen unavailable.");
        }
    });

    document.addEventListener("fullscreenchange", () => {

        if (!document.fullscreenElement) {
            updateExhibitionMode(false);
        }

    });
}
