// Written by backend/lively.js
const SCENES = [
 {
  "id": "cozy-aurora",
  "title": "Northern Lights",
  "reacts": [],
  "settings": [
   {
    "name": "strength",
    "label": "Brightness",
    "value": 1,
    "type": "slider",
    "min": 0.2,
    "max": 2,
    "step": 0.05
   },
   {
    "name": "low",
    "label": "Lower color",
    "value": "#2dffa0",
    "type": "color"
   },
   {
    "name": "high",
    "label": "Upper color",
    "value": "#8a4dff",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-contours",
  "title": "Contour Map",
  "reacts": [],
  "settings": [
   {
    "name": "lines",
    "label": "Lines",
    "value": 11,
    "type": "slider",
    "min": 4,
    "max": 24,
    "step": 1
   },
   {
    "name": "ink",
    "label": "Line color",
    "value": "#ffb27a",
    "type": "color"
   },
   {
    "name": "paper",
    "label": "Background",
    "value": "#14152a",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-fireflies",
  "title": "Firefly Woods",
  "reacts": [],
  "settings": [
   {
    "name": "count",
    "label": "Fireflies",
    "value": 1,
    "type": "slider",
    "min": 0.2,
    "max": 1.6,
    "step": 0.05
   },
   {
    "name": "light",
    "label": "Glow",
    "value": "#ffd75e",
    "type": "color"
   },
   {
    "name": "mist",
    "label": "Mist",
    "value": "#3f8f8a",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-hearth",
  "title": "Fireplace",
  "reacts": [],
  "settings": [
   {
    "name": "heat",
    "label": "Fire size",
    "value": 1,
    "type": "slider",
    "min": 0.4,
    "max": 1.6,
    "step": 0.05
   },
   {
    "name": "flame",
    "label": "Flame color",
    "value": "#ff6a1f",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-lagoon",
  "title": "Sunlit Lagoon",
  "reacts": [],
  "settings": [
   {
    "name": "shallow",
    "label": "Water",
    "value": "#19c3c9",
    "type": "color"
   },
   {
    "name": "sand",
    "label": "Sand",
    "value": "#e9cf9a",
    "type": "color"
   },
   {
    "name": "ripple",
    "label": "Ripples",
    "value": 1,
    "type": "slider",
    "min": 0.3,
    "max": 1.8,
    "step": 0.05
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-nebula",
  "title": "Deep Nebula",
  "reacts": [],
  "settings": [
   {
    "name": "gas",
    "label": "Gas",
    "value": "#ff5d8f",
    "type": "color"
   },
   {
    "name": "deep",
    "label": "Dust",
    "value": "#3a5bff",
    "type": "color"
   },
   {
    "name": "density",
    "label": "Density",
    "value": 1,
    "type": "slider",
    "min": 0.3,
    "max": 1.6,
    "step": 0.05
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-ocean",
  "title": "Golden Hour Sea",
  "reacts": [],
  "settings": [
   {
    "name": "sun",
    "label": "Sun height",
    "value": 0.32,
    "type": "slider",
    "min": 0,
    "max": 1,
    "step": 0.05
   },
   {
    "name": "waves",
    "label": "Waves",
    "value": 1,
    "type": "slider",
    "min": 0.2,
    "max": 2,
    "step": 0.05
   },
   {
    "name": "glow",
    "label": "Light",
    "value": "#ff8a4c",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-pixel-greenhouse",
  "title": "Pixel Greenhouse",
  "reacts": [
   "system"
  ],
  "settings": [
   {
    "name": "glass",
    "label": "Evening color",
    "value": "#2f4a5c",
    "type": "color"
   },
   {
    "name": "labels",
    "label": "Show the numbers",
    "value": true,
    "type": "checkbox"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-pixel-signal",
  "title": "Pixel Signal",
  "reacts": [
   "audio"
  ],
  "settings": [
   {
    "name": "strength",
    "label": "Strength",
    "value": 1,
    "type": "slider",
    "min": 0.3,
    "max": 2,
    "step": 0.05
   },
   {
    "name": "scheme",
    "label": "Night color",
    "value": "#2a2559",
    "type": "color"
   },
   {
    "name": "lights",
    "label": "Window color",
    "value": "#ffc45e",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-pixel-town",
  "title": "Pixel Town",
  "reacts": [],
  "settings": [
   {
    "name": "hour",
    "label": "Time of day",
    "value": 19.2,
    "type": "slider",
    "min": 0,
    "max": 24,
    "step": 0.05
   },
   {
    "name": "realTime",
    "label": "Follow the clock",
    "value": false,
    "type": "checkbox"
   },
   {
    "name": "rain",
    "label": "Rain",
    "value": false,
    "type": "checkbox"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-rain",
  "title": "Rainy Window",
  "reacts": [],
  "settings": [
   {
    "name": "amount",
    "label": "Rain",
    "value": 0.75,
    "type": "slider",
    "min": 0.1,
    "max": 1,
    "step": 0.05
   },
   {
    "name": "warm",
    "label": "Street lights",
    "value": "#ff9a4a",
    "type": "color"
   },
   {
    "name": "cool",
    "label": "Signs",
    "value": "#4aa8ff",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-record-player",
  "title": "Record Player",
  "reacts": [
   "audio",
   "track"
  ],
  "settings": [
   {
    "name": "wood",
    "label": "Table color",
    "value": "#6b3f2a",
    "type": "color"
   },
   {
    "name": "clock",
    "label": "Show the time",
    "value": true,
    "type": "checkbox"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-silk",
  "title": "Silk",
  "reacts": [],
  "settings": [
   {
    "name": "one",
    "label": "First color",
    "value": "#2b1a6b",
    "type": "color"
   },
   {
    "name": "two",
    "label": "Second color",
    "value": "#ff7a59",
    "type": "color"
   },
   {
    "name": "three",
    "label": "Third color",
    "value": "#ffd9a0",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-snowfall",
  "title": "Winter Cabin",
  "reacts": [],
  "settings": [
   {
    "name": "snow",
    "label": "Snow",
    "value": 1,
    "type": "slider",
    "min": 0.2,
    "max": 1.8,
    "step": 0.05
   },
   {
    "name": "window",
    "label": "Windows",
    "value": "#ffb14a",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 },
 {
  "id": "cozy-synthwave",
  "title": "Night Drive",
  "reacts": [],
  "settings": [
   {
    "name": "grid",
    "label": "Grid",
    "value": "#ff3fb4",
    "type": "color"
   },
   {
    "name": "sunTop",
    "label": "Sun top",
    "value": "#ffd65c",
    "type": "color"
   },
   {
    "name": "sunLow",
    "label": "Sun bottom",
    "value": "#ff2f8e",
    "type": "color"
   },
   {
    "name": "speed",
    "label": "Speed",
    "value": 1,
    "type": "slider",
    "min": 0,
    "max": 3,
    "step": 0.05
   }
  ]
 }
];
