import unittest

from pydantic import ValidationError

from main import (
    PerfilCliente,
    Ejercicio,
    Rutina,
    SolicitudRecomendacion,
    evaluar_recomendaciones,
)


class PruebasConsideracionesEntrenamiento(unittest.TestCase):
    def perfil(self, **cambios):
        datos = dict(
            objetivo="perder_grasa",
            experiencia="principiante",
            frecuencia_semanal=2,
            minutos_por_sesion=45,
            lugar="casa",
            equipamiento_casa=["mancuernas"],
        )
        datos.update(cambios)
        return PerfilCliente(**datos)

    def rutina(self):
        return Rutina(
            id=1,
            nombre="Rutina básica",
            objetivo="perder_grasa",
            nivel="principiante",
            frecuencia_semanal=2,
            duracion_min=40,
            lugar="casa",
            estado="publicada",
            ejercicios=[Ejercicio(
                nombre="Remo con mancuerna",
                nivel="principiante",
                lugar="casa",
                equipamiento="mancuernas",
            )],
        )

    def evaluar(self, perfil):
        return evaluar_recomendaciones(SolicitudRecomendacion(
            perfil=perfil, rutinas=[self.rutina()]
        ))

    def test_sin_consideraciones_no_aparece_alerta(self):
        resultado = self.evaluar(self.perfil())
        self.assertFalse(resultado["revision_consideraciones_requerida"])
        self.assertEqual(resultado["advertencias_consideraciones"], [])
        self.assertTrue(resultado["resultados"][0]["elegible"])

    def test_limitaciones_declaradas_exigen_revision_sin_diagnosticar(self):
        resultado = self.evaluar(self.perfil(consideraciones_entrenamiento={
            "version": 1,
            "estado": "limitaciones",
            "zonas": ["rodillas"],
            "evitar": ["saltos"],
        }))
        self.assertTrue(resultado["revision_consideraciones_requerida"])
        self.assertTrue(resultado["resultados"][0]["revision_consideraciones_requerida"])
        self.assertTrue(resultado["resultados"][0]["elegible"])
        self.assertIn("no determina contraindicaciones", resultado["advertencias_consideraciones"][-1])

    def test_nota_historica_sigue_requiriendo_revision(self):
        resultado = self.evaluar(self.perfil(restricciones="Molestias al entrenar"))
        self.assertTrue(resultado["revision_consideraciones_requerida"])

    def test_solicitud_de_conversacion_requiere_revision(self):
        resultado = self.evaluar(self.perfil(consideraciones_entrenamiento={
            "version": 1,
            "estado": "conversar",
            "zonas": [],
            "evitar": [],
        }))
        self.assertIn("solicita conversar", resultado["advertencias_consideraciones"][0])

    def test_rechaza_etiquetas_no_permitidas_y_repetidas(self):
        for zonas in (["rodillas", "rodillas"], ["lesion_grave"]):
            with self.subTest(zonas=zonas):
                with self.assertRaises(ValidationError):
                    self.perfil(consideraciones_entrenamiento={
                        "version": 1,
                        "estado": "limitaciones",
                        "zonas": zonas,
                        "evitar": [],
                    })

    def test_sin_limitaciones_no_acepta_zonas(self):
        with self.assertRaises(ValidationError):
            self.perfil(consideraciones_entrenamiento={
                "version": 1,
                "estado": "ninguna",
                "zonas": ["rodillas"],
                "evitar": [],
            })


if __name__ == "__main__":
    unittest.main()
