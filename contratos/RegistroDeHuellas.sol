// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Registro de Huellas
/// @notice Registro público de obras de arte físicas certificadas por Huella sobre Hedera.
/// Cada obra se identifica por su token NFT (HTS) y guarda la huella SHA-256 de su imagen
/// y su historia: exhibiciones, préstamos, restauraciones, tasaciones y la venta primaria.
/// Las reglas viven en el contrato: solo las galerías habilitadas escriben, una obra se
/// registra una sola vez, la historia no se puede editar ni borrar y la venta primaria
/// se asienta una única vez.
contract RegistroDeHuellas {
    enum Tipo { CERTIFICADO_EMITIDO, EXHIBICION, PRESTAMO, RESTAURACION, TASACION, VENTA }

    struct Obra {
        bytes32 sha256Imagen;
        string titulo;
        string artista;
        string ficha;        // JSON con año, técnica, medidas y descripción
        string metadataUri;  // metadata HIP-412 del NFT
        address galeria;     // quién la registró
        uint64 fecha;
        bool vendida;
    }

    struct Evento {
        Tipo tipo;
        string actor;
        string detalle;
        address firmante;
        uint64 fecha;
    }

    address public duenio;
    mapping(address => bool) public esGaleria;

    address[] private tokens;
    mapping(address => Obra) private obras;
    mapping(address => Evento[]) private historias;

    event GaleriaHabilitada(address indexed galeria, bool habilitada);
    event ObraRegistrada(address indexed token, bytes32 sha256Imagen, string titulo, string artista);
    event EventoRegistrado(address indexed token, uint256 indexed numero, Tipo tipo, string actor, string detalle);

    error SoloDuenio();
    error SoloGaleria();
    error ObraYaRegistrada();
    error ObraInexistente();
    error TipoNoPermitido();
    error ObraYaVendida();

    modifier soloDuenio() {
        if (msg.sender != duenio) revert SoloDuenio();
        _;
    }

    modifier soloGaleria() {
        if (!esGaleria[msg.sender]) revert SoloGaleria();
        _;
    }

    constructor() {
        duenio = msg.sender;
        esGaleria[msg.sender] = true;
        emit GaleriaHabilitada(msg.sender, true);
    }

    function habilitarGaleria(address galeria, bool habilitada) external soloDuenio {
        esGaleria[galeria] = habilitada;
        emit GaleriaHabilitada(galeria, habilitada);
    }

    function registrarObra(
        address token,
        bytes32 sha256Imagen,
        string calldata titulo,
        string calldata artista,
        string calldata ficha,
        string calldata metadataUri
    ) external soloGaleria {
        if (obras[token].fecha != 0) revert ObraYaRegistrada();
        obras[token] = Obra(sha256Imagen, titulo, artista, ficha, metadataUri, msg.sender, uint64(block.timestamp), false);
        tokens.push(token);
        emit ObraRegistrada(token, sha256Imagen, titulo, artista);
        _asentar(token, Tipo.CERTIFICADO_EMITIDO, artista, "");
    }

    /// @notice Exhibición, préstamo, restauración o tasación.
    function registrarEvento(address token, Tipo tipo, string calldata actor, string calldata detalle) external soloGaleria {
        if (tipo == Tipo.CERTIFICADO_EMITIDO || tipo == Tipo.VENTA) revert TipoNoPermitido();
        _existente(token);
        _asentar(token, tipo, actor, detalle);
    }

    /// @notice Venta primaria: se asienta una sola vez. Las reventas pagan regalía en el token HTS.
    function registrarVenta(address token, string calldata actor, string calldata detalle) external soloGaleria {
        _existente(token);
        if (obras[token].vendida) revert ObraYaVendida();
        obras[token].vendida = true;
        _asentar(token, Tipo.VENTA, actor, detalle);
    }

    function cantidadDeObras() external view returns (uint256) {
        return tokens.length;
    }

    function tokenEn(uint256 indice) external view returns (address) {
        return tokens[indice];
    }

    function obra(address token)
        external
        view
        returns (
            bytes32 sha256Imagen,
            string memory titulo,
            string memory artista,
            string memory ficha,
            string memory metadataUri,
            address galeria,
            uint64 fecha,
            bool vendida
        )
    {
        Obra storage o = obras[token];
        if (o.fecha == 0) revert ObraInexistente();
        return (o.sha256Imagen, o.titulo, o.artista, o.ficha, o.metadataUri, o.galeria, o.fecha, o.vendida);
    }

    function cantidadDeEventos(address token) external view returns (uint256) {
        return historias[token].length;
    }

    function evento(address token, uint256 indice)
        external
        view
        returns (Tipo tipo, string memory actor, string memory detalle, address firmante, uint64 fecha)
    {
        Evento storage e = historias[token][indice];
        return (e.tipo, e.actor, e.detalle, e.firmante, e.fecha);
    }

    /// @notice Toda la historia de una obra en una sola lectura.
    function historia(address token) external view returns (Evento[] memory) {
        return historias[token];
    }

    function _existente(address token) private view {
        if (obras[token].fecha == 0) revert ObraInexistente();
    }

    function _asentar(address token, Tipo tipo, string memory actor, string memory detalle) private {
        historias[token].push(Evento(tipo, actor, detalle, msg.sender, uint64(block.timestamp)));
        emit EventoRegistrado(token, historias[token].length, tipo, actor, detalle);
    }
}
