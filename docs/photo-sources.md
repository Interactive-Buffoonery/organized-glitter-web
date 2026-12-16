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
| Import photos                  | Kit and page progress review, only while the batch is empty                |

Import photos keeps the existing limit of 20 images, 25 MiB each, 50 MP decoded,
4 MiB per output and 40 MiB per batch. File selection keeps the original bytes
for review. Browsers may supply a single PNG without camera metadata when
pasting. Review dates before saving. ZIP, folder and CSV imports and archive
restore use their own structured inputs.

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
  Progress batch import needs multi-item Google support. Desktop needs a
  secure authorization return. Neither offers Google Photos yet.
