"""Export the sky from the packed Blender project in a background session."""
import bpy, os
s=next(s for s in bpy.data.scenes if s.name.startswith("07 "))
im=next(im for im in bpy.data.images if 'kloofendal' in im.name)
s.render.image_settings.file_format='JPEG'
s.render.image_settings.quality=91
s.view_settings.exposure=1.34
im.save_render(os.path.join(os.path.dirname(__file__),'sky.jpg'),scene=s)
