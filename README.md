# Room Layout

Plan a workshop in a 12 × 12 metre studio. Move a table from above, walk between the chairs at eye level, then take the layout into Blender or share it with another organizer.

**[Open the planner](https://maxihuang123-svg.github.io/room-layout/)** · [Download the single-file app](https://github.com/maxihuang123-svg/room-layout/releases/latest/download/room-layout.html)

## Demo

Switch from group tables to 48 seats in rows, move two stools apart and walk down the aisle. [Open the layout from the demo](https://maxihuang123-svg.github.io/room-layout/#layout=eJyN1kFrg0AUBOD_8s5mcd1Vo7-jt9KDbaQVkljitrQN-e8lprgpzOzzFoKfh2F441k--9M0jEdpbSancTxIK1P42A3jxhaSyRD6wyTt41mG3fxM-H7vpZWXt244SSZf0m6cqYtMfuZfTXl9TejC_M78kt1gAWFhSqdAB2Fuaq9Aj-AKVyJn56eTrkLOmUpztRJpYeothFslUgobJVIKbZ7OlEPYmxgqh7A3MVUOcW9irNZUFktYnLtcuYTVuQuWS1ieNRC2JwbLIWxPDJZD3J4YbG68xycAtucuWC7x2Yn5cAn7swbC_sRgOYT1icFyiNuzBJub2mEIyxNz5RCfniUdDmF5VjjYnSVU6hxszpIpd8pcWdNgp6wVdcpYUZfeKsrSU0VZeqkoU4bKmbzGUBkqDpWhotCnd4q79Exxl14p7pSR8qbAt8IrG8UhPjLWaA52RmfpeeIuvU7cxcZMw65fClP-HV9vmuo_fMokdM_7_mEM3X6S9iz78fh6-7i6_i_t9nL5BdtoH1k) to edit it or print the floor plan.

https://github.com/user-attachments/assets/cc6a4403-ed13-4840-a052-e26abf57a14d

[![Workshop layout with six group tables in a 3D cutaway](docs/studio.png)](https://maxihuang123-svg.github.io/room-layout/)

## Share a plan

Open **Controls → Share layout** and copy the link. Your co-organizer can preview the floor plan and seat count, keep their current setup or open a separate editable copy. Undo brings back the previous layout. Each link captures one moment. Copy a fresh link after making changes.

The planner compresses the layout into the part of the URL after the `#`. Anyone with the link can read the layout. There is no upload or shared account. The offline file creates links to the public planner. Use **Save layout** and **Open layout** to exchange files entirely offline or when a messaging app truncates a long link.

For the setup crew, **Download floor plan (.svg)** exports a printable drawing with a one-metre grid, the screen and entrance, fixed equipment and furniture counts. Open it in your browser and choose Print.

## Try a layout

1. Open **Controls**, choose **Presentation rows** and press **Apply**. The room starts with 48 seats facing the screen.
2. Switch to **Floor plan** and drag a stool. Press **R** to rotate it by 45 degrees. The editor flags collisions with other furniture and fixed objects.
3. Choose **Walk** and click in the room. Move with **WASD** or the arrow keys, look around with the mouse, then press **Esc** to release the pointer. Touchscreens have an on-screen walking pad.
4. Select **Controls → Save layout** to keep an editable copy. Choose **Export 3D model** to get a GLB file.

| Floor plan | Walk |
| --- | --- |
| [![Overhead arrangement](docs/plan.png)](docs/plan.png) | [![View between the tables](docs/walk.png)](docs/walk.png) |

### Controls

| In the editor | In Walk view |
| --- | --- |
| Drag furniture to move it. Use arrow keys for fine adjustments. | Select slot 1 and click a piece to pick it up. |
| Drag the background to orbit. Shift-drag to pan. | Use slots 2–6 or the scroll wheel to choose furniture. |
| Press R to rotate. Delete removes a selection. | Aim at the floor and click to place. Press R to turn the outline. |
| Use Undo and Redo to compare changes. | A red outline means the position is blocked. |

## Keep or share your work

The current layout is saved in browser storage when available. Use **Save layout** before clearing it. **Open layout** imports a JSON file from this planner. A GLB export contains the scene for other 3D tools and cannot be reopened as a layout. The app does not upload your files.

Studio 12 is a fictional example with estimated furniture dimensions. The model does not check accessibility, venue capacity or emergency routes. Check the real space before setting up.

## Build

Open the downloaded HTML directly in a modern browser with WebGL enabled. No server, account or installation is required. To change the planner, use Node.js 22 or newer.

```sh
npm ci --prefer-offline
npm run build
npx playwright install chromium
npm test
```

The build produces a self-contained `dist/index.html`. Tests exercise link previews, printable plans, layout changes, JSON round trips, malformed input, GLB output, walk controls, mobile widths and offline operation.

[room.js](src/room.js) generates the room, furniture geometry and textures in code. [planner.js](src/planner.js) contains the four starting layouts, collision checks, undo history and camera modes. To create another arrangement, add a preset in `preset()` and an option to [the layout selector](src/index.html). Positions use metres from the room centre.

[MIT license](LICENSE) · [Three.js license](THREE-LICENSE.txt)
