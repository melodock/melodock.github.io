# Hardware MIDI input

Connect a controller recognized by the operating system. Open **MIDI input** using the cable icon in the studio toolbar, choose **Enable MIDI devices**, and grant the browser permission. Select one of the devices listed, or choose **Off** to close the connection. A single available input is selected automatically on first connection. The studio retains the selected input when it disconnects and reconnects with the same port ID.

Select an instrument track to monitor the controller through its mixer channel. Use **Record MIDI** or **R** to record it from the playhead. Incoming velocity determines amplitude and acoustic sample layer. Pedal sustain applies per channel and is captured as extended note length in the editable take. The input also handles retriggers, all-notes-off and device removal. Recorded notes use Web MIDI receipt timestamps to account for time spent waiting for the UI thread.

This workflow needs a browser with Web MIDI on HTTPS or localhost and permission to open the device. Computer keys and the on-screen piano remain available across browsers. Device access starts from a button press and is scoped to the selected port for this studio visit.

## Implementation plan

1. Request Web MIDI permission from the connection dialog and enumerate connected inputs. Request ordinary MIDI message access.
2. Route the selected device to the selected instrument track. Reuse the live note and recording paths used by the computer keyboard.
3. Track note gates and sustain for each MIDI channel. Release active notes when the device, target track or connection changes.
4. Verify MIDI message interpretation and exercise device selection, recording, sustain and disconnect through the production studio.

Web MIDI provides input ports, receipt timestamps and connection state events on supported secure browser origins. [W3C Web MIDI API](https://www.w3.org/TR/webmidi/)

## Verification

Browser automation covers multiple devices, explicit permission, selection, recorded velocity and sustain, reconnect, and keyboard fallback. A macOS virtual CoreMIDI source also exercised native Web MIDI in desktop Chrome, including an emulated narrow viewport. Physical-controller behavior depends on the device and operating system.
