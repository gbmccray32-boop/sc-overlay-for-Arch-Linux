"""Read the data files in a Dressing Room Blender export and trim it for iPad."""
import io
import json
import struct
import sys
import warnings
import zipfile

from PIL import Image


def read_export(path):
    with zipfile.ZipFile(path) as archive:
        entries = archive.namelist()
        if any(entries.count(name) != 1 for name in ('scene.json', 'scene.glb')):
            raise ValueError('Choose a Blender export ZIP containing scene.json and scene.glb.')
        if archive.getinfo('scene.json').file_size > 2_000_000:
            raise ValueError('Export metadata is too large.')
        metadata = json.loads(archive.read('scene.json'))
        if metadata.get('package') != 'sc-dressing-room-blender' or metadata.get('version') != 2:
            raise ValueError('Choose a version 2 SC Dressing Room Blender export ZIP.')
        size = archive.getinfo('scene.glb').file_size
        if size > 512 * 1024 * 1024:
            raise ValueError('The exported model exceeds 512 MB.')
        with archive.open('scene.glb') as model:
            if struct.unpack('<4sII', model.read(12)) != (b'glTF', 2, size):
                raise ValueError('The export must contain a glTF 2 binary model.')
            length, kind = struct.unpack('<I4s', model.read(8))
            if not 0 < length <= 16_000_000 or kind != b'JSON':
                raise ValueError('Invalid model metadata.')
            scene = json.loads(model.read(length))
            binary_length, kind = struct.unpack('<I4s', model.read(8))
            if kind != b'BIN\0' or size != 28 + length + binary_length:
                raise ValueError('The model must have one embedded binary buffer.')
            binary = model.read(binary_length)
            if len(binary) != binary_length:
                raise ValueError('The embedded model is incomplete.')
    return metadata['loadout'], scene, binary


def trim_model(scene, binary):
    nodes = scene['nodes']
    rig = {'Spine2', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm'}
    joints = {nodes[index]['name'] for skin in scene['skins'] for index in skin['joints']}
    if not rig <= joints:
        raise ValueError('The export does not have the skeleton needed for Standing.')
    if len(scene['buffers']) != 1 or 'uri' in scene['buffers'][0]:
        raise ValueError('The model must have one embedded binary buffer.')
    if scene.get('extensionsRequired'):
        raise ValueError('The model uses unsupported glTF extensions.')
    scene_index = scene.get('scene', 0)
    root = scene['scenes'][scene_index]
    root['nodes'] = [index for index in root['nodes']
                     if nodes[index]['name'].startswith(('rig:', 'Char_Armor_', 'Char_Clothing_'))]
    if not any(nodes[index]['name'].startswith('rig:') for index in root['nodes']):
        raise ValueError('No compatible player rig was found in the export.')
    scene['scenes'] = [root]
    scene['scene'] = 0
    for node in nodes:
        node.pop('camera', None)
        node.pop('extensions', None)
    for key in ('extensions', 'extensionsUsed', 'cameras', 'animations'):
        scene.pop(key, None)

    old_views = scene['bufferViews']
    views, images, textures = [], [], []
    payload = bytearray()

    def align():
        payload.extend(bytes((-len(payload)) % 4))

    def add_view(data, **fields):
        align()
        views.append({'buffer': 0, 'byteOffset': len(payload), 'byteLength': len(data), **fields})
        payload.extend(data)
        return len(views) - 1

    def read_view(index):
        view = old_views[index]
        start = view.get('byteOffset', 0)
        end = start + view['byteLength']
        if view['buffer'] != 0 or not 0 <= start <= end <= len(binary):
            raise ValueError('Invalid embedded model data.')
        return memoryview(binary)[start:end]

    view_map = {}
    for accessor in scene['accessors']:
        if 'sparse' in accessor:
            raise ValueError('The model uses unsupported sparse geometry.')
        index = accessor.get('bufferView')
        if index is None:
            continue
        if index not in view_map:
            fields = {k: old_views[index][k] for k in ('byteStride', 'target') if k in old_views[index]}
            view_map[index] = add_view(read_view(index), **fields)
        accessor['bufferView'] = view_map[index]

    texture_map = {}
    for material in scene.get('materials', []):
        for key in ('normalTexture', 'occlusionTexture', 'emissiveTexture', 'extensions'):
            material.pop(key, None)
        pbr = material.get('pbrMetallicRoughness', {})
        pbr.pop('metallicRoughnessTexture', None)
        pbr.update(metallicFactor=0.1, roughnessFactor=0.68)
        texture = pbr.get('baseColorTexture')
        if texture is None:
            continue
        index = texture['index']
        if index not in texture_map:
            original = scene['textures'][index]
            source = scene['images'][original['source']]
            with Image.open(io.BytesIO(read_view(source['bufferView'])), formats=['PNG', 'JPEG']) as image:
                image.thumbnail((512, 512), Image.Resampling.LANCZOS)
                rgba = image.convert('RGBA')
                encoded = io.BytesIO()
                if rgba.getchannel('A').getextrema()[0] < 255:
                    mime = 'image/png'
                    rgba.save(encoded, format='PNG', optimize=True)
                else:
                    mime = 'image/jpeg'
                    rgba.convert('RGB').save(encoded, format='JPEG', quality=84, optimize=True)
            images.append({'bufferView': add_view(encoded.getvalue()), 'mimeType': mime})
            textures.append({'source': len(images) - 1,
                             **({'sampler': original['sampler']} if 'sampler' in original else {})})
            texture_map[index] = len(textures) - 1
        texture['index'] = texture_map[index]
        texture.pop('extensions', None)
    align()
    scene.update(textures=textures, images=images, bufferViews=views, buffers=[{'byteLength': len(payload)}])
    return payload


def write_model(path, scene, binary):
    metadata = json.dumps(scene, separators=(',', ':')).encode()
    metadata += b' ' * ((-len(metadata)) % 4)
    with open(path, 'wb') as model:
        model.write(struct.pack('<4sII', b'glTF', 2, 28 + len(metadata) + len(binary)))
        model.write(struct.pack('<I4s', len(metadata), b'JSON'))
        model.write(metadata)
        model.write(struct.pack('<I4s', len(binary), b'BIN\0'))
        model.write(binary)


if __name__ == '__main__':
    warnings.simplefilter('error', Image.DecompressionBombWarning)
    try:
        loadout, scene, binary = read_export(sys.argv[1])
        write_model(sys.argv[2], scene, trim_model(scene, binary))
        with open(sys.argv[3], 'w', encoding='utf-8') as output:
            json.dump(loadout, output)
    except (ValueError, KeyError, TypeError, IndexError, OSError, struct.error,
            zipfile.BadZipFile, Image.DecompressionBombWarning, Image.DecompressionBombError) as error:
        message = str(error) if type(error) is ValueError else 'The ZIP has invalid Blender export data.'
        print('Import error: ' + message, file=sys.stderr)
        sys.exit(1)
