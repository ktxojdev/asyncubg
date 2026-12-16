/*global Ultraviolet*/
self.__uv$config = {
    prefix: '/cdn/u/',
    bare: '/net/transport/',
    encodeUrl: Ultraviolet.codec.xor.encode,
    decodeUrl: Ultraviolet.codec.xor.decode,
    handler: '/net/u.handler.js',
    client: '/net/u.client.js',
    bundle: '/net/u.bundle.js',
    config: '/net/u.config.js',
    sw: '/net/u.worker.js',
};
