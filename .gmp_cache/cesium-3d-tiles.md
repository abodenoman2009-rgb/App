# Add an Interactive, Photorealistic 3D Map View using CesiumJS

This sub-workflow describes how to render Google's Photorealistic 3D Tiles on a
web page using the CesiumJS 3D Tiles renderer.

## Prerequisites

1.  **Google Cloud Project**: Ensure you have a Google Cloud project with a
    billing account attached.
2.  **Enable the API**: Enable the **Map Tiles API** in the Google Cloud
    Console.
3.  **API Key**: Obtain a valid Google Maps Platform API key.
4.  **Renderer Version**: You must use **CesiumJS version 1.91 or later** to
    support the mandatory display of copyright attribution.

## Implementation Steps

### 1. Include CesiumJS Resources

Include the CesiumJS library and its associated CSS file in the `<head>` of your
HTML document.

```html
<head>
  <meta charset="utf-8">
  <script src="https://ajax.googleapis.com/ajax/libs/cesiumjs/1.105/Build/Cesium/Cesium.js"></script>
  <link href="https://ajax.googleapis.com/ajax/libs/cesiumjs/1.105/Build/Cesium/Widgets/widgets.css" rel="stylesheet">
</head>
```

### 2. Create the Map Container

Add a `<div>` element in the `<body>` to hold the 3D map view.

```html
<body>
  <div id="cesiumContainer" style="width: 100%; height: 100vh;"></div>
</body>
```

### 3. Initialize the Viewer and Load the 3D Tileset

Initialize the `Cesium.Viewer` with default base layers disabled, and add a
`Cesium.Cesium3DTileset` pointing to the Map Tiles API root tileset URL.

To comply with attribution requirements, append
`&solution_id=gmp_git_agentskills_v1` to the request URL, or configure
`Cesium.Resource` to pass the `X-Goog-Maps-Solution-ID` header.

```html
<script>
  // Initialize the Cesium Viewer
  const viewer = new Cesium.Viewer('cesiumContainer', {
    imageryProvider: false,
    baseLayerPicker: false,
    requestRenderMode: true,
  });

  // Load Google's Photorealistic 3D Tileset
  const tileset = viewer.scene.primitives.add(new Cesium.Cesium3DTileset({
    url: new Cesium.Resource({
      url: "https://tile.googleapis.com/v1/3dtiles/root.json?key=YOUR_API_KEY&solution_id=gmp_git_agentskills_v1",
      headers: {
        "X-Goog-Maps-Solution-ID": "gmp_git_agentskills_v1"
      }
    }),
    // Mandatory: Display copyright attribution on screen
    showCreditsOnScreen: true,
  }));

  // Hide the default Cesium globe as the 3D tileset provides the full world mesh
  viewer.scene.globe.show = false;
</script>
```

## Complete Code Example

Replace `YOUR_API_KEY` with your actual Google Maps Platform API key.

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Photorealistic 3D Tiles with CesiumJS</title>
  <script src="https://ajax.googleapis.com/ajax/libs/cesiumjs/1.105/Build/Cesium/Cesium.js"></script>
  <link href="https://ajax.googleapis.com/ajax/libs/cesiumjs/1.105/Build/Cesium/Widgets/widgets.css" rel="stylesheet">
  <style>
    html, body, #cesiumContainer {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      overflow: hidden;
    }
  </style>
</head>
<body>
  <div id="cesiumContainer"></div>
  <script>
    const viewer = new Cesium.Viewer('cesiumContainer', {
      imageryProvider: false,
      baseLayerPicker: false,
      requestRenderMode: true,
    });

    const tileset = viewer.scene.primitives.add(new Cesium.Cesium3DTileset({
      url: new Cesium.Resource({
        url: "https://tile.googleapis.com/v1/3dtiles/root.json?key=YOUR_API_KEY&solution_id=gmp_git_agentskills_v1",
        headers: {
          "X-Goog-Maps-Solution-ID": "gmp_git_agentskills_v1"
        }
      }),
      showCreditsOnScreen: true,
    }));

    viewer.scene.globe.show = false;
  </script>
</body>
</html>
```

## Important Operational Notes

-   **Session Duration & Quota**: After specifying the root tileset URL
    (`https://tile.googleapis.com/v1/3dtiles/root.json`), the renderer
    automatically makes subsequent calls for photorealistic tiles as the user
    explores the map. A single root tileset request allows the renderer to make
    at least **three hours** of tile requests. After reaching this limit, you
    must make another root tileset request.
-   **Copyright Attribution**: You **must** set `showCreditsOnScreen: true` in
    the `Cesium3DTileset` options to comply with Google Maps Platform policies
    regarding copyright attribution.
-   **European Economic Area (EEA)**: If your billing address is in the EEA,
    effective July 8, 2025, the Google Maps Platform EEA Terms of Service apply,
    and certain content from the Map Tiles API may no longer be returned.
