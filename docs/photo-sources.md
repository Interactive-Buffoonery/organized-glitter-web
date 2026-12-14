# Photo sources

Use `PhotoSourceMenu` around one button and keep its file input outside the
button. A file selection or pasted image goes through the same change handler.
The source menu does not save files. Keep the destination's validation, crop,
compression and save behavior in that handler.

## Picker inventory

| Destination                    | Entry points                                                               |
| ------------------------------ | -------------------------------------------------------------------------- |
| Kit and coloring page progress | Composer, new note form or sheet, edit drawer                              |
| Kit                            | Create and edit cover dropzone, replace cover, add to album                |
| Coloring book                  | Create and edit cover dropzone and replacement                             |
| Coloring page                  | Empty artwork and Manage photos                                            |
| Profile                        | Avatar upload and replacement in the crop dialog                           |
| Color references               | Swatch and strip batches. Take photo keeps the existing rear camera input. |
| Symbol request                 | Choose and replace before sending                                          |

Browsers may supply a PNG without camera metadata when pasting. ZIP, folder
and CSV imports and archive restore use their own structured inputs.

## Availability

- Choose File comes first. Paste from Clipboard follows when the browser exposes
  clipboard reads. Only that action requests clipboard access. Cmd+V or Ctrl+V
  on the photo button or open menu also accepts image files provided by a paste
  event. Text fields and editors keep their normal paste behavior.
- The desktop shell handles marked single inputs. Apple Photos is third on Mac
  and absent on Windows and the web. Multiple inputs use the web menu until
  the shell advertises `organizedGlitter.multiplePhotos`. The camera input
  bypasses the menu.
- [Google Photos](google-photos.md) comes last for enabled beta accounts in
  supported browsers. Color references append one selection at a time.
  Desktop needs a secure authorization return before offering Google Photos.
