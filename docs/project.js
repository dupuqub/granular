// The sample project, as plain data. Project, Stage and Vision all read this one copy.
// Buttons, tabs and pictures live in workspace.js, never in here.
// A main object has an id. A reference names that id in main, and holds only its own values.
// Each plane is flat and sits at one z. A higher z is closer to the camera.
function plane(name, X, Y, Z, Width, Height) {
  return { group: 'Actors', name, main: 'plane', section: 'Its own values', values: { X, Y, Z, Width, Height } }
}
const projectItems = [
  {
    group: 'Scenes', name: 'Planes', values: {},
    actors: [
      plane('Plane A', 0, 0, 0, 8, 5),
      plane('Plane B', -1.2, .1, 1, 4.4, 3.2),
      plane('Plane C', -.4, -.5, 2, 2.6, 1.6),
      plane('Plane D', 2, 1, 3, 2.4, 1.2)
    ]
  },
  { group: 'Scenes', name: 'Test room', section: 'Dimensions', values: { Width: 1280, Height: 720 } },
  { id: 'plane', group: 'Gallery', name: 'Plane', section: 'Initial values', values: { Color: '#5c9eff', Width: 4, Height: 2.5 } },
  { group: 'Actors', name: 'Player', section: 'Variables', values: { Speed: 240, JumpForce: 420, Health: 3 } },
  { group: 'Actors', name: 'Moving wall', section: 'Variables', values: { Speed: 60, Travel: 180 } },
  { group: 'Art', name: 'Wall tile', section: 'Pixels', values: { Width: 32, Height: 32 } },
  { group: 'Sounds', name: 'Jump', section: 'Playback', values: { Volume: 80, Pitch: 1 } }
]
