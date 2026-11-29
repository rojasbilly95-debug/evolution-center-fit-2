"""Similitud semantica multilingue con ONNX para memoria limitada."""

from functools import lru_cache
from pathlib import Path

import numpy as np
from fastembed import TextEmbedding


# Conservamos el mismo modelo multilingue MiniLM.
# FastEmbed utiliza su implementacion ONNX cuantizada.
MODELO = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"

# Cache compartida entre construccion y ejecucion.
CARPETA_CACHE = Path(__file__).resolve().parent / ".fastembed_cache"


@lru_cache(maxsize=1)
def obtener_modelo() -> TextEmbedding:
    """Carga una sola instancia de ONNX."""
    return TextEmbedding(
        model_name=MODELO,
        cache_dir=str(CARPETA_CACHE),
        threads=1,
        enable_cpu_mem_arena=False,
    )


def _similitudes(
    descripcion_cliente: str,
    descripciones_rutinas: list[str],
) -> list[float]:
    """Calcula similitudes sin cambiar el orden de las rutinas."""

    textos = [
        descripcion_cliente,
        *descripciones_rutinas,
    ]

    # Lotes pequenos para limitar el consumo de memoria.
    vectores = list(
        obtener_modelo().embed(
            textos,
            batch_size=2,
        )
    )

    if len(vectores) != len(textos):
        raise RuntimeError(
            "El modelo no genero todos los vectores."
        )

    vector_cliente = vectores[0]

    norma_cliente = float(
        np.linalg.norm(vector_cliente)
    )

    resultados = []

    for vector_rutina in vectores[1:]:

        norma_rutina = float(
            np.linalg.norm(vector_rutina)
        )

        denominador = (
            norma_cliente * norma_rutina
        )

        if denominador:
            coseno = float(
                np.dot(
                    vector_cliente,
                    vector_rutina,
                )
            ) / denominador
        else:
            coseno = 0.0

        coseno = max(
            -1.0,
            min(1.0, coseno),
        )

        resultados.append(
            round(coseno, 4)
        )

    return resultados


def comparar_semanticamente(
    descripcion_cliente: str,
    descripciones_rutinas: list[str],
) -> list[dict]:
    """Ordena las rutinas por similitud descendente."""

    if not descripcion_cliente.strip():
        raise ValueError(
            "La descripcion del cliente esta vacia."
        )

    if not descripciones_rutinas:
        return []

    if any(
        not descripcion.strip()
        for descripcion in descripciones_rutinas
    ):
        raise ValueError(
            "Las rutinas deben tener descripciones."
        )

    similitudes = _similitudes(
        descripcion_cliente,
        descripciones_rutinas,
    )

    resultados = [
        {
            "descripcion": descripcion,
            "similitud_coseno": similitud,
        }
        for descripcion, similitud in zip(
            descripciones_rutinas,
            similitudes,
        )
    ]

    resultados.sort(
        key=lambda item: item["similitud_coseno"],
        reverse=True,
    )

    return resultados


def obtener_similitudes_por_posicion(
    descripcion_cliente: str,
    descripciones_rutinas: list[str],
) -> list[float]:
    """
    Devuelve las similitudes en el mismo orden
    que las rutinas recibidas.
    """

    if not descripciones_rutinas:
        return []

    if not descripcion_cliente.strip():
        raise ValueError(
            "La descripcion del cliente esta vacia."
        )

    if any(
        not descripcion.strip()
        for descripcion in descripciones_rutinas
    ):
        raise ValueError(
            "Existe una descripcion de rutina vacia."
        )

    return _similitudes(
        descripcion_cliente,
        descripciones_rutinas,
    )


if __name__ == "__main__":

    cliente = (
        "Soy principiante y quiero mejorar "
        "mi condicion fisica general."
    )

    rutinas = [
        (
            "Acondicionamiento fisico basico "
            "con fuerza y resistencia progresiva."
        ),
        (
            "Entrenamiento avanzado de "
            "levantamiento de cargas elevadas."
        ),
    ]

    resultados = comparar_semanticamente(
        cliente,
        rutinas,
    )

    for resultado in resultados:
        print(resultado)