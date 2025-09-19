import {
    FilesetResolver,
    ObjectDetector,
} from "@mediapipe/tasks-vision";
import { useEffect, useRef, useState } from "react";


export default function ObjectDetectionDemo() {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const detectorRef = useRef(null);



    const [scoreThreshold, setScoreThreshold] = useState(0.5);
    const [maxResults, setMaxResults] = useState(5);



    // 1. Import all videos
    const videos = import.meta.glob("/src/videos/*.{mp4,MP4}", { eager: true });

    // 2. Convert to array
    const videoList = Object.entries(videos).map(([path, mod]) => ({
        name: path.split("/").pop(),
        url: mod.default,
    }));

    // 3. Initialize state using videoList
    const [videoFile, setVideoFile] = useState(videoList[0]?.url || "/test.MP4");





    const [loadingDetector, setLoadingDetector] = useState(true);
    const [detectorProgress, setDetectorProgress] = useState(0);

    // layout mode
    const [mode, setMode] = useState("overlay"); // "overlay" | "sideBySide"

    // video controls
    const [progress, setProgress] = useState(0);
    const [duration, setDuration] = useState(0);

    // Load Mediapipe
    useEffect(() => {
        async function initDetector() {
            let progressVal = 0;
            const interval = setInterval(() => {
                progressVal = Math.min(progressVal + Math.random() * 20, 90);
                setDetectorProgress(progressVal);
            }, 200);

            try {
                const vision = await FilesetResolver.forVisionTasks(
                    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.2/wasm"
                );

                detectorRef.current = await ObjectDetector.createFromOptions(vision, {
                    baseOptions: {
                        modelAssetPath:
                            "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
                        delegate: "GPU",
                    },
                    scoreThreshold,
                    maxResults,
                    runningMode: "VIDEO",
                });


                clearInterval(interval);
                setDetectorProgress(100);
                setTimeout(() => setLoadingDetector(false), 300);

                requestAnimationFrame(detectFrame);
            } catch (err) {
                clearInterval(interval);
                console.error("Failed to load Mediapipe:", err);
            }
        }

        initDetector();
    }, []);

    // Video events
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        const updateTime = () => setProgress(video.currentTime);
        const setVideoDuration = () => setDuration(video.duration);

        video.addEventListener("timeupdate", updateTime);
        video.addEventListener("loadedmetadata", setVideoDuration);

        return () => {
            video.removeEventListener("timeupdate", updateTime);
            video.removeEventListener("loadedmetadata", setVideoDuration);
        };
    }, []);

    const handleScrub = (e) => {
        const newTime = parseFloat(e.target.value);
        setProgress(newTime);
        if (videoRef.current) {
            videoRef.current.currentTime = newTime;
        }
    };
    useEffect(() => {
        if (detectorRef.current) {
            detectorRef.current.setOptions({ scoreThreshold, maxResults });
        }
    }, [scoreThreshold, maxResults]);

    // detection loop
    async function detectFrame() {
        if (!detectorRef.current || !videoRef.current) {
            requestAnimationFrame(detectFrame);
            return;
        }

        const video = videoRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const result = detectorRef.current.detectForVideo(video, performance.now());

        if (result.detections) {
            // 🟢 Always draw the video frame into the canvas 
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);


            ctx.strokeStyle = "lime";
            ctx.lineWidth = 3;
            ctx.font = "72px Arial";
            ctx.fillStyle = "lime";
            // ctx.textBaseline = "top";

            for (const detection of result.detections) {
                const box = detection.boundingBox;
                ctx.strokeRect(box.originX, box.originY, box.width, box.height);

                const label = `${detection.categories[0].categoryName} (${Math.round(
                    detection.categories[0].score * 100
                )}%)`;
                ctx.fillText(
                    label,
                    box.originX,
                    box.originY > 20 ? box.originY - 5 : 20
                );
            }
        }

        requestAnimationFrame(detectFrame);
    }


    const mediaRecorderRef = useRef(null);
    const recordedChunksRef = useRef([]);
    const [isRecording, setIsRecording] = useState(false);

    function startRecording() {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const stream = canvas.captureStream(30); // 30 FPS
        recordedChunksRef.current = [];

        const mediaRecorder = new MediaRecorder(stream, {
            mimeType: "video/webm; codecs=vp9",
        });

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                recordedChunksRef.current.push(e.data);
            }
        };

        mediaRecorder.onstop = () => {
            const blob = new Blob(recordedChunksRef.current, {
                type: "video/webm",
            });
            const url = URL.createObjectURL(blob);

            const a = document.createElement("a");
            a.href = url;
            a.download = "detected_video.webm";
            a.click();
            URL.revokeObjectURL(url);
        };

        mediaRecorder.start();
        mediaRecorderRef.current = mediaRecorder;
        setIsRecording(true);
    }

    function stopRecording() {
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state !== "inactive") {
            recorder.stop();
            setIsRecording(false);
        }
    }

    function startAutoDownload() {
        const canvas = canvasRef.current;
        const video = videoRef.current;
        if (!canvas || !video) return;

        recordedChunksRef.current = [];

        // ⚠️ Temporarily disable loop
        const wasLooping = video.loop;
        video.loop = false;

        const stream = canvas.captureStream(30); // 30 FPS
        const mediaRecorder = new MediaRecorder(stream, {
            mimeType: "video/webm; codecs=vp9",
        });

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                recordedChunksRef.current.push(e.data);
            }
        };

        mediaRecorder.onstop = () => {
            const blob = new Blob(recordedChunksRef.current, {
                type: "video/webm",
            });
            const url = URL.createObjectURL(blob);

            const a = document.createElement("a");
            a.href = url;
            a.download = "detected_video.webm";
            a.click();
            URL.revokeObjectURL(url);
            setIsRecording(false);

            // 🔁 Restore looping after download
            video.loop = wasLooping;
        };

        const handleEnded = () => {
            if (mediaRecorder.state !== "inactive") {
                mediaRecorder.stop();
            }
            video.removeEventListener("ended", handleEnded);
        };

        video.addEventListener("ended", handleEnded);

        // ▶️ Start recording + playback from beginning
        video.currentTime = 0;
        video.play();
        mediaRecorder.start();
        mediaRecorderRef.current = mediaRecorder;
        setIsRecording(true);
    }




    return (
        <div className="page-container">



            <div className="control-panel">
                {/* Layout options */}
                <div>
                    <label>
                        <input
                            type="radio"
                            name="layout"
                            value="overlay"
                            checked={mode === "overlay"}
                            onChange={() => setMode("overlay")}
                        />
                        Overlay
                    </label>
                    <label>
                        <input
                            type="radio"
                            name="layout"
                            value="sideBySide"
                            checked={mode === "sideBySide"}
                            onChange={() => setMode("sideBySide")}
                        />
                        Side by Side
                    </label>
                </div>

                {/* Video selector */}
                <div className="video-selector">
                    <label>Choose video: </label>
                    <select
                        value={videoFile}
                        onChange={(e) => setVideoFile(e.target.value)}
                    >
                        {videoList.map((vid, idx) => (
                            <option key={vid.url} value={vid.url}>
                                {vid.name || `Video ${idx + 1}`}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Threshold slider */}
                <div className="slider-control">
                    <label>
                        Threshold: {scoreThreshold.toFixed(2)}
                        <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={scoreThreshold}
                            onChange={(e) => setScoreThreshold(Number(e.target.value))}
                        />
                    </label>
                </div>

                {/* Max results slider */}
                <div className="slider-control">
                    <label>
                        Max results: {maxResults}
                        <input
                            type="range"
                            min="1"
                            max="7"
                            step="1"
                            value={maxResults}
                            onChange={(e) => setMaxResults(Number(e.target.value))}
                        />
                    </label>
                </div>
            </div>



            {loadingDetector && (
                <div className="loader-overlay">
                    <p>Loading Mediapipe...</p>
                    <div className="loader-bar">
                        <div
                            className="loader-progress"
                            style={{ width: `${detectorProgress}%` }}
                        ></div>
                    </div>
                </div>
            )}

            {/* {mode === "overlay" ? ( */}
            <div className="record-buttons">
                <button onClick={startRecording} disabled={isRecording}>
                    🎥 Start Recording
                </button>
                <button onClick={stopRecording} disabled={!isRecording}>
                    💾 Stop & Download
                </button>
                <button onClick={startAutoDownload} disabled={isRecording}>
                    ⚡ Generate & Download Video
                </button>
            </div>

                <div className="video-container">
                    <video
                        ref={videoRef}
                        src={videoFile}
                        autoPlay
                        loop
                        muted
                        playsInline
                    />

                    <canvas ref={canvasRef} className="overlay-canvas" />
                </div>
            {/* ) : (
                <div className="side-by-side">
                    <video
                        ref={videoRef}
                        src="/test.MP4"
                        autoPlay
                        loop
                        muted
                        playsInline
                    />


                    <canvas ref={canvasRef} />
                </div>
            )} */}

            {/* Progress bar */}
            <input
                type="range"
                min="0"
                max={duration || 0}
                step="0.01"
                value={progress}
                onChange={handleScrub}
                className="video-progress"
            />
        </div>
    );
}
