import type { RawPoint } from "../track";

/*
 * Invented activities for tests and mock screens (T3.16). Every value is
 * made up, and each is chosen so its numbers can be worked by hand.
 */

/** When the invented runs start. */
export const RUN_START = "2026-11-02T07:00:00.000Z";
const startMs = Date.parse(RUN_START);

/**
 * A 2.5 km run worked by hand: a point every 10 seconds for 2,500 seconds,
 * at a metre a second, with the device's distance. Heart rate is 100 for the
 * first 1,000 seconds, 150 for the next 1,000 and 160 to the end. Elevation
 * is 0 for 500 metres, climbs a metre each point to 50 at 1,000 metres,
 * stays there to 1,500, falls back to 0 at 2,000 and stays.
 */
export function steadyRun(): RawPoint[] {
  return Array.from({ length: 251 }, (_, i) => ({
    t: startMs + i * 10_000,
    dist: i * 10,
    hr: i < 100 ? 100 : i < 200 ? 150 : 160,
    ele: i < 50 ? 0 : i <= 100 ? i - 50 : i <= 150 ? 50 : i <= 200 ? 200 - i : 0,
    cad: 170,
  }));
}

/**
 * A walk north along the prime meridian with a pause: 11 points 10 seconds
 * apart, a 100-second gap, then 11 more. Each step is 0.0009° of latitude,
 * about 100 metres; no distance from the device, so it is worked out from
 * the places.
 */
export function walkWithPause(): RawPoint[] {
  const points: RawPoint[] = [];
  for (let i = 0; i < 22; i += 1) {
    const t = i < 11 ? i * 10 : 200 + (i - 11) * 10;
    points.push({ t: startMs + t * 1000, lat: 51 + i * 0.0009, lon: 0, ele: 12.34 });
  }
  return points;
}

/**
 * An invented GPX file as a recording app might write it: two tracks (a
 * short walk to the start, then a longer run), Garmin's extension for heart
 * rate and cadence under a prefix, a plain power, a comment, an entity in a
 * name and a name in character data.
 */
export const SAMPLE_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<!-- an invented file -->
<gpx version="1.1" creator="An invented app" xmlns="http://www.topografix.com/GPX/1/1"
  xmlns:ns3="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <metadata><name>The file's name</name><time>2026-11-02T07:00:00Z</time></metadata>
  <trk>
    <name><![CDATA[Park & back]]></name>
    <type>running</type>
    <trkseg>
      <trkpt lat="51.50000" lon="-0.12000"><ele>10.0</ele><time>2026-11-02T07:02:00Z</time>
        <extensions><ns3:TrackPointExtension><ns3:hr>140</ns3:hr><ns3:cad>85</ns3:cad></ns3:TrackPointExtension><power>210</power></extensions></trkpt>
      <trkpt lat="51.50010" lon="-0.12000"><ele>10.5</ele><time>2026-11-02T07:02:05Z</time>
        <extensions><ns3:TrackPointExtension><ns3:hr>142</ns3:hr><ns3:cad>86</ns3:cad></ns3:TrackPointExtension></extensions></trkpt>
      <trkpt lat="51.50020" lon="-0.12000"><ele>11.0</ele><time>2026-11-02T07:02:10Z</time>
        <extensions><ns3:TrackPointExtension><ns3:hr>145</ns3:hr></ns3:TrackPointExtension></extensions></trkpt>
    </trkseg>
    <trkseg>
      <trkpt lat="51.50030" lon="-0.12000"><ele>11.5</ele><time>2026-11-02T07:02:15Z</time></trkpt>
      <trkpt lat="51.50040" lon="-0.12000"><ele>12.0</ele><time>2026-11-02T07:02:20Z</time></trkpt>
    </trkseg>
  </trk>
  <trk>
    <name>Walk to the park &amp; a stretch</name>
    <type>Walk</type>
    <trkseg>
      <trkpt lat="51.49990" lon="-0.12000"><time>2026-11-02T07:00:00Z</time></trkpt>
      <trkpt lat="51.49995" lon="-0.12000"><time>2026-11-02T07:00:10Z</time></trkpt>
    </trkseg>
  </trk>
</gpx>
`;
